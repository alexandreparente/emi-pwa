import { Circle } from '../../vendor/ol/ol.min.js';
import { leituraBoa, PRECISAO_MAX } from '../nucleo/gps/leituras.js';
import { textoCoordenada, textoUtm } from '../nucleo/geo/textos.js';
import { formatNumberPt } from '#nucleo/geo/coordenadas-formato.js';
import { byId } from '#interface/componentes/dom.js';
import { perguntar } from '#interface/componentes/govbr-ds-mod/pergunta/pergunta.js';
import { bus, state } from '../nucleo/aplicativo-estado.js';

/**
 * GPS do aparelho (navigator.geolocation.watchPosition, alta precisão). O switch GPS do rodapé (#gps-switch) liga e
 * desliga e sempre mostra o estado: "Minha posição" (barra do mapa, #mapa-posicao) e Gravar trilha também ligam o GPS, e
 * o switch acompanha. Desligar com a trilha gravando pede confirmação (a trilha para). Permissão negada ou posição
 * indisponível desligam o GPS (o switch volta) com um aviso. Minha posição passa a seguir a posição: o mapa acompanha cada
 * leitura, no zoom que o usuário escolher (ao começar, no mínimo o 17); o zoom continua seguindo; arrastar o mapa ou
 * Ajustar param de seguir; tocar de novo volta a seguir. Estado do botão (data-gps): sem atributo =
 * desligado; "ligado" = GPS ligado sem seguir; "seguindo". Com a página oculta (outro aplicativo na frente, tela apagada)
 * o GPS pausa, e volta ao reaparecer. No mapa, a posição (ícone location-crosshairs) e o círculo da precisão; a dica do
 * switch traz a precisão, a coordenada em graus e em UTM e a trilha. Cada leitura vai ao bus ('gps'); a última boa
 * (até 15 m) fica em state.gps.
 * Recebe: o mapa (mapa/mapa-ol.js) e notify. Devolve: { ligar, ligado, definirTextoTrilha, atualizarDica } para a trilha.
 */
export function criarPosicao(mapa, notify) {
    const camadaPrecisao = mapa.camada({ nome: 'gps', z: 640, estilo: mapa.estilo({ color: '#1351b4', weight: 1, fillOpacity: 0.12 }) });
    const circulo = mapa.ler({ type: 'Point', coordinates: [0, 0] });
    let ponto = null;   // a posição: o ícone location-crosshairs (Font Awesome), centrado no ponto, em azul com contorno branco (app.css)
    const tirarPosicao = () => { camadaPrecisao.getSource().clear(); if (ponto) mapa.tirarMarca(ponto); ponto = null; };
    function mostrarPosicao({ lat, lon, precisao }) {
        // no Web Mercator, o metro do mapa cresce com a latitude
        circulo.setGeometry(new Circle(mapa.coordenada([lon, lat]), precisao / Math.cos(lat * Math.PI / 180)));
        if (ponto) { ponto.setPosition(mapa.coordenada([lon, lat])); return; }
        camadaPrecisao.getSource().addFeature(circulo);
        ponto = mapa.marca([lon, lat], '<span aria-hidden="true" class="icone icone-location-crosshairs"></span>', 'marca-gps');
    }
    const botao = byId('mapa-posicao'), chave = byId('gps-switch'), caixa = chave.closest('.gps-chave');
    let vigia = null, ultima = null, seguir = false, pausado = false, aproximarNaPrimeira = false;
    let textoTrilha = () => '';
    const ligadoAgora = () => vigia !== null || pausado;

    /** O switch mostra o estado; a dica (tooltip.js, 1ª linha em negrito) traz a precisão, a coordenada e a trilha */
    function dica() {
        chave.checked = ligadoAgora();
        const linhas = [];
        if (!ligadoAgora()) linhas.push('GPS desligado', 'Ligue para ver a sua posição no mapa');
        else if (!ultima) linhas.push('GPS ligado', 'Procurando o sinal…');
        else {
            linhas.push(`GPS ligado: precisão ±${formatNumberPt(ultima.precisao, ultima.precisao < 10 ? 1 : 0)} m`);
            if (!leituraBoa(ultima)) linhas.push(`Pior que ${PRECISAO_MAX} m: não entra na trilha`);
            linhas.push(textoCoordenada(ultima.lat, ultima.lon, state.preferencias.coordenadas, state.preferencias.casas[state.preferencias.coordenadas]), textoUtm(ultima.lat, ultima.lon));
        }
        const t = textoTrilha();
        if (t) linhas.push(t);
        const txt = linhas.join('\n');
        // com a dica aberta, o título está guardado em data-dica (tooltip.js): atualiza lá para não voltar o antigo
        if (caixa.dataset.dica != null) caixa.dataset.dica = txt; else caixa.title = txt;
    }

    function recebeu(pos) {
        const c = pos.coords;
        ultima = { lat: c.latitude, lon: c.longitude, precisao: c.accuracy, alt: Number.isFinite(c.altitude) ? c.altitude : null, t: pos.timestamp || Date.now() };
        if (leituraBoa(ultima)) state.gps = ultima;
        mostrarPosicao(ultima);
        if (seguir) { centrar(aproximarNaPrimeira); aproximarNaPrimeira = false; }
        bus.emit('gps', ultima);
        dica();
    }

    function falhou(err) {
        const motivo = err.code === 1 ? 'a permissão de localização foi negada (libere nas configurações do navegador)'
            : err.code === 2 ? 'posição indisponível (ligue a localização do aparelho)' : 'o GPS demorou a responder';
        // falha passageira (sem sinal por um instante) com uma leitura recente: segue esperando, sem aviso
        if (err.code !== 1 && ultima && Date.now() - ultima.t < 60000) return;
        // sem permissão ou sem localização no aparelho: desliga (o switch volta); demora: avisa e segue procurando
        if (err.code === 3) { notify('GPS: o sinal está demorando; seguimos procurando.', 'erro'); return; }
        notify('GPS: ' + motivo + '.', 'erro');
        desligar();
    }

    /** Estado do botão Minha posição */
    function marcar() {
        if (vigia === null && !pausado) botao.removeAttribute('data-gps'); else botao.dataset.gps = seguir ? 'seguindo' : 'ligado';
        botao.setAttribute('aria-pressed', String(seguir));
        botao.title = seguir ? 'Seguindo a posição' : 'Minha posição';
    }

    /** Centra o mapa na posição, no zoom atual (o do usuário); `aproximar`: ao começar a seguir, no mínimo o 17. Com o mapa em
     *  movimento (zoom dos botões, da roda ou da pinça), a leitura não o interrompe */
    function centrar(aproximar = false) {
        const vista = mapa.ol.getView();
        if (!ultima || (!aproximar && (vista.getAnimating() || vista.getInteracting()))) return;
        mapa.centrar([ultima.lat, ultima.lon], aproximar ? Math.max(mapa.zoom(), 17) : undefined);
    }

    function vigiar() {
        vigia = navigator.geolocation.watchPosition(recebeu, falhou, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    }

    function ligar() {
        if (vigia !== null || pausado) return true;
        if (!('geolocation' in navigator)) { notify('Este navegador não tem GPS.', 'erro'); return false; }
        if (!globalThis.isSecureContext) { notify('O navegador só libera o GPS em endereço seguro (https).', 'erro'); return false; }
        vigiar();
        marcar();
        dica();
        return true;
    }

    function desligar() {
        if (vigia !== null) navigator.geolocation.clearWatch(vigia);
        vigia = null; ultima = null; state.gps = null; seguir = false; pausado = false;
        tirarPosicao();
        marcar();
        bus.emit('gps-desligado');
        dica();
    }

    // o switch do rodapé: ligar; desligar (com a trilha gravando, pergunta antes, porque a trilha para)
    chave.addEventListener('change', async () => {
        if (chave.checked) { if (!ligar()) dica(); return; }
        if (!ligadoAgora()) return;
        if (state.gravandoTrilha) {
            chave.checked = true;
            const r = await perguntar({ titulo: 'Desligar o GPS?', texto: 'A trilha está sendo gravada. Desligar o GPS para a gravação (os pontos já gravados ficam).',
                botoes: [{ valor: 'nao', rotulo: 'Continuar gravando', primario: true }, { valor: 'sim', rotulo: 'Desligar o GPS' }] });
            if (r !== 'sim') { dica(); return; }
        }
        desligar();
    });

    bus.on('minha-posicao', () => {
        if (!ligar()) return;
        seguir = true;
        if (ultima) centrar(true); else { aproximarNaPrimeira = true; notify('Procurando a sua posição…'); }
        marcar();
    });
    // arrastar o mapa ou Ajustar (bus 'parar-seguir') para de seguir; o zoom não (o mapa continua centrado na posição)
    const pararDeSeguir = () => { if (seguir) { seguir = false; marcar(); } };
    mapa.ao('arrasto', pararDeSeguir);
    bus.on('parar-seguir', pararDeSeguir);
    // página oculta: pausa o GPS (economiza bateria); visível de novo: retoma
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden' && vigia !== null) {
            navigator.geolocation.clearWatch(vigia);
            vigia = null; pausado = true;
        } else if (document.visibilityState === 'visible' && pausado) {
            pausado = false;
            vigiar();
        }
        marcar();
    });
    bus.on('preferencias', dica);
    dica();

    return {
        ligar,
        ligado: ligadoAgora,
        /** A trilha informa o que a dica do switch mostra dela */
        definirTextoTrilha(fn) { textoTrilha = fn; dica(); },
        atualizarDica: dica,
    };
}

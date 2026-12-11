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
 * leitura; arrastar o mapa para de seguir; tocar de novo volta a seguir. Estado do botão (data-gps): sem atributo =
 * desligado; "ligado" = GPS ligado sem seguir; "seguindo". Com a página oculta (outro aplicativo na frente, tela apagada)
 * o GPS pausa, e volta ao reaparecer. No mapa, a posição (ícone location-crosshairs) e o círculo da precisão; a dica do
 * switch traz a precisão, a coordenada em graus e em UTM e a trilha. Cada leitura vai ao bus ('gps'); a última boa
 * (até 15 m) fica em state.gps.
 * Recebe: o mapa Leaflet e notify. Devolve: { ligar, ligado, definirTextoTrilha, atualizarDica } para a trilha.
 */
export function criarPosicao(mapa, notify) {
    mapa.createPane('gps').style.zIndex = '640';
    const circulo = L.circle([0, 0], { pane: 'gps', radius: 1, color: '#1351b4', weight: 1, fillOpacity: 0.12, interactive: false });
    // a posição: o ícone location-crosshairs (Font Awesome), centrado no ponto, em azul com contorno branco (app.css)
    const ponto = L.marker([0, 0], { pane: 'gps', interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'marca-gps', html: '<span aria-hidden="true" class="icone icone-location-crosshairs"></span>', iconSize: [30, 30], iconAnchor: [15, 15] }) });
    const botao = byId('mapa-posicao'), chave = byId('gps-switch'), caixa = chave.closest('.gps-chave');
    let vigia = null, ultima = null, seguir = false, pausado = false;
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
            linhas.push(textoCoordenada(ultima.lat, ultima.lon, state.preferencias.coordenadas), textoUtm(ultima.lat, ultima.lon));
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
        circulo.setLatLng([ultima.lat, ultima.lon]).setRadius(ultima.precisao).addTo(mapa);
        ponto.setLatLng([ultima.lat, ultima.lon]).addTo(mapa);
        if (seguir) centrar();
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
        botao.title = vigia === null && !pausado ? 'Minha posição: liga o GPS e segue a sua posição'
            : seguir ? 'Seguindo a sua posição (arraste o mapa para parar de seguir)' : 'Minha posição: volta a seguir a sua posição';
    }

    let animando = false;   // o próprio app move o mapa (seguir): não conta como arrasto
    function centrar() {
        if (!ultima) return;
        animando = true;
        mapa.setView([ultima.lat, ultima.lon], Math.max(mapa.getZoom(), 17));
        animando = false;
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
        mapa.removeLayer(circulo); mapa.removeLayer(ponto);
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
        if (ultima) centrar(); else notify('Procurando a sua posição…');
        marcar();
    });
    // arrastar o mapa para de seguir
    mapa.on('dragstart', () => { if (seguir && !animando) { seguir = false; marcar(); } });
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

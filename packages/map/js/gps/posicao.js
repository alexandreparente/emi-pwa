import { leituraBoa, PRECISAO_MAX } from '../nucleo/gps/leituras.js';
import { textoCoordenada, textoUtm } from '../nucleo/geo/textos.js';
import { formatNumberPt } from '../nucleo/geo/format.js';
import { byId } from '../../componentes/dom.js';
import { bus, state } from '../nucleo/estado.js';

/**
 * GPS do aparelho (navigator.geolocation.watchPosition, alta precisão), como nos aplicativos de mapa: não há liga e
 * desliga. "Minha posição" (barra do mapa, #mapa-posicao) liga o GPS no primeiro toque (o navegador pede a permissão) e
 * passa a seguir a posição: o mapa acompanha cada leitura. Arrastar o mapa para de seguir; tocar de novo volta a seguir.
 * Estado do botão (data-gps): sem atributo = desligado; "ligado" = GPS ligado sem seguir; "seguindo". Gravar trilha
 * também liga o GPS. Com a página oculta (outro aplicativo na frente, tela apagada) o GPS pausa, e volta ao reaparecer.
 * Mostra a posição (ícone location-crosshairs) e o círculo da precisão no mapa e, no rodapé, a coordenada em graus e em
 * UTM, a precisão e o estado da trilha. Cada leitura vai ao bus ('gps'); a última boa (até 15 m) fica em state.gps.
 * Recebe: o mapa Leaflet e notify. Devolve: { ligar, ligado, definirTextoTrilha, atualizarRodape } para a trilha.
 */
export function criarPosicao(mapa, notify) {
    mapa.createPane('gps').style.zIndex = '640';
    const circulo = L.circle([0, 0], { pane: 'gps', radius: 1, color: '#1351b4', weight: 1, fillOpacity: 0.12, interactive: false });
    // a posição: o ícone location-crosshairs (Font Awesome), centrado no ponto, em azul com contorno branco (app.css)
    const ponto = L.marker([0, 0], { pane: 'gps', interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'marca-gps', html: '<span aria-hidden="true" class="icone icone-location-crosshairs"></span>', iconSize: [30, 30], iconAnchor: [15, 15] }) });
    const botao = byId('mapa-posicao'), texto = byId('gps-texto');
    let vigia = null, ultima = null, seguir = false, pausado = false;
    let textoTrilha = () => '';

    function rodape() {
        const partes = [];
        if (vigia === null) partes.push('GPS desligado.');
        else if (!ultima) partes.push('Procurando o sinal do GPS…');
        else {
            const pref = state.preferencias;
            partes.push(textoCoordenada(ultima.lat, ultima.lon, pref.coordenadas), textoUtm(ultima.lat, ultima.lon),
                `±${formatNumberPt(ultima.precisao, ultima.precisao < 10 ? 1 : 0)} m` + (leituraBoa(ultima) ? '' : ` (pior que ${PRECISAO_MAX} m: não entra na trilha)`));
        }
        const t = textoTrilha();
        if (t) partes.push(t);
        texto.textContent = partes.join(' · ');
        texto.classList.toggle('gps-ruim', !!ultima && !leituraBoa(ultima));
    }

    function recebeu(pos) {
        const c = pos.coords;
        ultima = { lat: c.latitude, lon: c.longitude, precisao: c.accuracy, alt: Number.isFinite(c.altitude) ? c.altitude : null, t: pos.timestamp || Date.now() };
        if (leituraBoa(ultima)) state.gps = ultima;
        circulo.setLatLng([ultima.lat, ultima.lon]).setRadius(ultima.precisao).addTo(mapa);
        ponto.setLatLng([ultima.lat, ultima.lon]).addTo(mapa);
        if (seguir) centrar();
        bus.emit('gps', ultima);
        rodape();
    }

    function falhou(err) {
        const motivo = err.code === 1 ? 'a permissão de localização foi negada (libere nas configurações do navegador)'
            : err.code === 2 ? 'posição indisponível (ligue a localização do aparelho)' : 'o GPS demorou a responder';
        // falha passageira (sem sinal por um instante) com uma leitura recente: segue esperando, sem aviso
        if (err.code !== 1 && ultima && Date.now() - ultima.t < 60000) return;
        notify('GPS: ' + motivo + '.', 'erro');
        if (err.code === 1) desligar();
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
        rodape();
        return true;
    }

    function desligar() {
        if (vigia !== null) navigator.geolocation.clearWatch(vigia);
        vigia = null; ultima = null; state.gps = null; seguir = false; pausado = false;
        mapa.removeLayer(circulo); mapa.removeLayer(ponto);
        marcar();
        bus.emit('gps-desligado');
        rodape();
    }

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
    bus.on('preferencias', rodape);
    rodape();

    return {
        ligar,
        ligado: () => vigia !== null || pausado,
        /** A trilha informa o que o rodapé mostra dela */
        definirTextoTrilha(fn) { textoTrilha = fn; rodape(); },
        atualizarRodape: rodape,
    };
}

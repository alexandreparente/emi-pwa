import { leituraBoa, PRECISAO_MAX } from '../nucleo/gps/coleta.js';
import { textoCoordenada, textoUtm } from '../nucleo/geo/textos.js';
import { formatNumberPt } from '../nucleo/geo/format.js';
import { byId } from '../../componentes/dom.js';
import { bus, state } from '../nucleo/estado.js';

/**
 * GPS do aparelho (navigator.geolocation.watchPosition, alta precisão): liga e desliga pelo botão do rodapé, por "Minha
 * posição" (barra do mapa) ou quando a coleta e a trilha precisam. Mostra a posição (ícone location-crosshairs) e o círculo da precisão no mapa e, no
 * rodapé, a coordenada em graus e em UTM, a precisão e o estado da trilha. Cada leitura vai ao bus ('gps'); a última
 * boa (precisão até 15 m) fica em state.gps.
 * Recebe: o mapa Leaflet e notify. Devolve: { ligar, ligado, textoTrilha } para a coleta e a trilha (mesma seção).
 */
export function criarPosicao(mapa, notify) {
    mapa.createPane('gps').style.zIndex = '640';
    const circulo = L.circle([0, 0], { pane: 'gps', radius: 1, color: '#1351b4', weight: 1, fillOpacity: 0.12, interactive: false });
    // a posição: o ícone location-crosshairs (Font Awesome), centrado no ponto, em azul com contorno branco (app.css)
    const ponto = L.marker([0, 0], { pane: 'gps', interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'marca-gps', html: '<span aria-hidden="true" class="icone icone-location-crosshairs"></span>', iconSize: [30, 30], iconAnchor: [15, 15] }) });
    const botao = byId('gps-ligar'), texto = byId('gps-texto');
    let vigia = null, ultima = null, centralizar = false;
    let textoTrilha = () => '';

    function rodape() {
        const partes = [];
        if (vigia === null) partes.push('GPS desligado.');
        else if (!ultima) partes.push('Procurando o sinal do GPS…');
        else {
            const pref = state.preferencias;
            partes.push(textoCoordenada(ultima.lat, ultima.lon, pref.coordenadas), textoUtm(ultima.lat, ultima.lon),
                `±${formatNumberPt(ultima.precisao, ultima.precisao < 10 ? 1 : 0)} m` + (leituraBoa(ultima) ? '' : ` (pior que ${PRECISAO_MAX} m: não entra na coleta nem na trilha)`));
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
        if (centralizar) { centralizar = false; mapa.setView([ultima.lat, ultima.lon], Math.max(mapa.getZoom(), 17)); }
        bus.emit('gps', ultima);
        rodape();
    }

    function falhou(err) {
        const motivo = err.code === 1 ? 'a permissão de localização foi negada (libere nas configurações do navegador)'
            : err.code === 2 ? 'posição indisponível (ligue a localização do aparelho)' : 'o GPS demorou a responder';
        // falha passageira (sem sinal por um instante) com uma leitura recente: segue esperando, sem aviso
        if (err.code !== 1 && ultima && Date.now() - ultima.t < 60000) return;
        notify('GPS: ' + motivo + '.');
        if (err.code === 1) desligar();
    }

    function ligar() {
        if (vigia !== null) return true;
        if (!('geolocation' in navigator)) { notify('Este navegador não tem GPS.'); return false; }
        if (!globalThis.isSecureContext) { notify('O navegador só libera o GPS em endereço seguro (https).'); return false; }
        vigia = navigator.geolocation.watchPosition(recebeu, falhou, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
        botao.setAttribute('aria-pressed', 'true');
        botao.classList.add('ativo');
        rodape();
        return true;
    }

    function desligar() {
        if (vigia !== null) navigator.geolocation.clearWatch(vigia);
        vigia = null; ultima = null; state.gps = null;
        mapa.removeLayer(circulo); mapa.removeLayer(ponto);
        botao.setAttribute('aria-pressed', 'false');
        botao.classList.remove('ativo');
        bus.emit('gps-desligado');
        rodape();
    }

    botao.addEventListener('click', () => {
        if (vigia === null) ligar();
        else if (state.gravandoTrilha) notify('Pare a trilha antes de desligar o GPS.');
        else desligar();
    });
    bus.on('minha-posicao', () => {
        if (ultima) mapa.setView([ultima.lat, ultima.lon], Math.max(mapa.getZoom(), 17));
        else if (ligar()) { centralizar = true; notify('Procurando a sua posição…'); }
    });
    bus.on('preferencias', rodape);
    rodape();

    return {
        ligar,
        ligado: () => vigia !== null,
        /** A trilha informa o que o rodapé mostra dela */
        definirTextoTrilha(fn) { textoTrilha = fn; rodape(); },
        atualizarRodape: rodape,
    };
}

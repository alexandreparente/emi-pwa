import { byId, criar } from '../../componentes/dom.js';
import { bus, state } from '../nucleo/estado.js';

/**
 * Mapa (Leaflet, global L): cria o mapa em #mapa, sem o controle de zoom do Leaflet (a barra flutuante faz o zoom), com o mapa
 * base escolhido no botão Mapa base do canto do mapa (menu com os blocos XYZ da lista de provedores; o crédito vai para o
 * rodapé do Leaflet). A barra flutuante tem zoom, nível,
 * Ajustar (enquadra as camadas e a trilha) e Minha posição (avisa a seção GPS pelo bus).
 * Recebe: { providers, defaultId } (catalogos/provedores.js). Devolve: o mapa Leaflet, que o main.js entrega às outras seções.
 */
const BRASIL = [[-33.8, -74], [5.3, -34.7]];

/** Limites de tudo o que está no mapa (camadas visíveis, a camada em edição, trilha e posição), ou null */
function limitesDoConteudo() {
    const b = L.latLngBounds([]);
    const feicoes = [...state.camadas.filter(c => c.visivel && c.id !== state.editando).flatMap(c => c.feicoes), ...state.rascunho];
    if (feicoes.length) b.extend(L.geoJSON({ type: 'FeatureCollection', features: feicoes }).getBounds());
    state.trilha.forEach(p => b.extend([p.lat, p.lon]));
    if (state.gps) b.extend([state.gps.lat, state.gps.lon]);
    return b.isValid() ? b : null;
}

export function criarMapa({ providers, defaultId }) {
    const mapa = L.map('mapa', { zoomControl: false, attributionControl: true, maxZoom: 22, tapHold: true });
    mapa.attributionControl.setPrefix('Leaflet');
    mapa.fitBounds(BRASIL);

    // mapa base
    const lista = byId('mapa-base-menu');
    let base = null;
    const itens = providers.map(p => {
        const b = criar('button', 'br-item mapa-base-item');
        b.type = 'button';
        b.setAttribute('role', 'menuitemradio');
        b.dataset.base = p.id;
        b.innerHTML = '<span aria-hidden="true" class="icone icone-check"></span> ';
        b.append(p.name);
        b.addEventListener('click', () => usar(p.id));
        return b;
    });
    if (itens.length) lista.replaceChildren(...itens);
    else lista.replaceChildren(criar('p', 'mapa-base-vazio', 'Nenhum mapa base na lista.'));
    function usar(id) {
        const p = providers.find(x => x.id === id) || providers[0];
        if (base) mapa.removeLayer(base);
        base = null;
        itens.forEach(b => b.setAttribute('aria-checked', String(!!p && b.dataset.base === p.id)));
        if (!p) return;
        base = L.tileLayer(p.template, { maxZoom: 22, maxNativeZoom: 19, attribution: p.creditText, subdomains: 'abc', crossOrigin: true }).addTo(mapa);
    }
    usar(defaultId);

    // barra flutuante
    const nivel = byId('mapa-nivel');
    const mostrarNivel = () => { nivel.textContent = String(Math.round(mapa.getZoom())); };
    mapa.on('zoomend', mostrarNivel);
    mostrarNivel();
    byId('mapa-mais').addEventListener('click', () => mapa.zoomIn());
    byId('mapa-menos').addEventListener('click', () => mapa.zoomOut());
    const ajustar = () => {
        const b = limitesDoConteudo();
        if (b) mapa.fitBounds(b, { padding: [24, 24], maxZoom: 18 });
        else mapa.fitBounds(BRASIL);
    };
    byId('mapa-ajustar').addEventListener('click', ajustar);
    bus.on('ajustar', ajustar);
    byId('mapa-posicao').addEventListener('click', () => bus.emit('minha-posicao'));

    // o tamanho da área muda com a barra lateral e o rodapé
    new ResizeObserver(() => mapa.invalidateSize()).observe(byId('mapa'));
    return mapa;
}

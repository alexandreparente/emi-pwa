import { byId } from '#interface/componentes/dom.js';
import { listaMapasBase, mapaBaseEmUso } from '../nucleo/mapas-base.js';
import { bus, camadaVetorial, state } from '../nucleo/aplicativo-estado.js';
import { configurarCache, ladrilho } from '../persistencia/ladrilhos.js';
import { camadaPmtiles } from './pmtiles-camada.js';

/**
 * Mapa (Leaflet, global L): cria o mapa em #mapa, sem o controle de zoom do Leaflet (a barra flutuante faz o zoom), com o mapa
 * base escolhido em Configurações > Mapa base (preferencias.mapaBase, entre os do aplicativo e os cadastrados: nucleo/mapas-base.js;
 * troca quando as preferências mudam, bus 'preferencias'; o crédito vai para o rodapé do Leaflet). A barra flutuante tem
 * zoom, nível, Ajustar (enquadra a camada vetorial selecionada na lista; sem ela, ou vazia, as camadas visíveis, a trilha e a
 * posição; e para de seguir a posição) e Minha posição (avisa a seção GPS pelo bus).
 * Um mapa base PMTiles (arquivo guardado no aparelho) vem de mapa/pmtiles-camada.js; com erro, avisa (notify) e fica sem
 * mapa base. Com o cache do mapa base ligado (Configurações > Mapa base, preferencias.cacheMapaBase), os ladrilhos passam por
 * persistencia/ladrilhos.js (rede primeiro; sem internet, a cópia guardada); desligado, o L.tileLayer de sempre.
 * Recebe: { providers, defaultId, notify } (catalogos/provedores.js). Devolve: o mapa Leaflet, que o main.js entrega às outras seções.
 */
const BRASIL = [[-33.8, -74], [5.3, -34.7]];

/** Camada de ladrilhos que busca cada um por persistencia/ladrilhos.js (rede primeiro, cópia guardada sem internet) */
const CamadaComCache = L.TileLayer.extend({
    createTile(coords, done) {
        const img = document.createElement('img');
        img.alt = '';
        img.setAttribute('role', 'presentation');
        ladrilho(this.getTileUrl(coords)).then((blob) => {
            const u = URL.createObjectURL(blob);
            img.onload = () => { URL.revokeObjectURL(u); done(null, img); };
            img.onerror = () => { URL.revokeObjectURL(u); done(new Error('ladrilho inválido'), img); };
            img.src = u;
        }, (erro) => done(erro, img));
        return img;
    },
});

/** Limites de tudo o que está no mapa (camadas visíveis, a camada em edição, trilha e posição), ou null */
/** Limites da camada vetorial selecionada na lista (a em edição, como está no desenho; a de consulta, os do arquivo), ou null */
function limitesDaSelecionada() {
    const c = camadaVetorial(state.selecionada);
    if (!c) return null;
    if (c.consulta) { const l = c.consulta.limites; return l ? L.latLngBounds([[l[1], l[0]], [l[3], l[2]]]) : null; }
    const feicoes = c.id === state.editando ? state.rascunho : c.feicoes;
    if (!feicoes.length) return null;
    const b = L.geoJSON({ type: 'FeatureCollection', features: feicoes }).getBounds();
    return b.isValid() ? b : null;
}

function limitesDoConteudo() {
    const b = L.latLngBounds([]);
    const feicoes = [...state.camadas.filter(c => c.visivel && c.id !== state.editando).flatMap(c => c.feicoes), ...state.rascunho];
    if (feicoes.length) b.extend(L.geoJSON({ type: 'FeatureCollection', features: feicoes }).getBounds());
    state.trilha.forEach(p => b.extend([p.lat, p.lon]));
    if (state.gps) b.extend([state.gps.lat, state.gps.lon]);
    return b.isValid() ? b : null;
}

export function criarMapa({ providers, defaultId, notify = () => {} }) {
    const mapa = L.map('mapa', { zoomControl: false, attributionControl: true, maxZoom: 22, tapHold: true });
    mapa.attributionControl.setPrefix('Leaflet');
    mapa.fitBounds(BRASIL);

    // mapa base: o escolhido nas preferências (ou o padrão do aplicativo)
    let base = null, emUso = '';
    function usarMapaBase() {
        const p = mapaBaseEmUso(listaMapasBase(providers, state.preferencias.mapasBase || []), state.preferencias.mapaBase, defaultId);
        const cache = state.preferencias.cacheMapaBase || { ligado: false, mb: 200 };
        configurarCache(cache);
        const chave = p ? [p.id, p.template, p.creditText, cache.ligado].join(' ') : '';
        if (chave === emUso) return;
        emUso = chave;
        if (base) mapa.removeLayer(base);
        base = null;
        mapa.getContainer().dataset.mapaBase = p ? p.id : '';
        if (p && p.pmtiles) {
            camadaPmtiles(p.id, { maxZoom: 22, attribution: p.creditText || p.name }).then((c) => {
                if (emUso !== chave) return;   // trocou de mapa base enquanto abria
                base = c.addTo(mapa);
                c.bringToBack();
            }, (e) => notify(`Mapa base "${p.name}": ${e.message}`, 'erro'));
            return;
        }
        const opcoes = { maxZoom: 22, maxNativeZoom: 19, attribution: p?.creditText || p?.host, subdomains: 'abc', crossOrigin: true };
        base = p ? (cache.ligado ? new CamadaComCache(p.template, opcoes) : L.tileLayer(p.template, opcoes)).addTo(mapa) : null;
    }
    usarMapaBase();
    bus.on('preferencias', usarMapaBase);

    // barra flutuante
    const nivel = byId('mapa-nivel');
    const mostrarNivel = () => { nivel.textContent = String(Math.round(mapa.getZoom())); };
    mapa.on('zoomend', mostrarNivel);
    mostrarNivel();
    byId('mapa-mais').addEventListener('click', () => mapa.zoomIn());
    byId('mapa-menos').addEventListener('click', () => mapa.zoomOut());
    const ajustar = () => {
        bus.emit('parar-seguir');   // Minha posição deixa de seguir (gps/posicao.js), senão a próxima leitura desfaria o enquadramento
        const b = limitesDaSelecionada() || limitesDoConteudo();
        if (b) mapa.fitBounds(b, { padding: [24, 24], maxZoom: 18 });
        else mapa.fitBounds(BRASIL);
    };
    byId('mapa-ajustar').addEventListener('click', ajustar);
    bus.on('ajustar', ajustar);
    byId('mapa-posicao').addEventListener('click', () => bus.emit('minha-posicao'));

    // o tamanho da área muda com a barra lateral e o rodapé
    new ResizeObserver(() => mapa.invalidateSize()).observe(byId('mapa'));
    // a barra de pesquisa termina antes da barra de zoom: a largura desta vai para --mapa-zoom-largura (app.css)
    const zoom = document.querySelector('.mapa-flutuante');
    new ResizeObserver(() => byId('mapa').parentElement.style.setProperty('--mapa-zoom-largura', zoom.offsetWidth + 'px')).observe(zoom);
    return mapa;
}

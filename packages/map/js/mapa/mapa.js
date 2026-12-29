import { byId } from '#interface/componentes/dom.js';
import { listaMapasBase, mapaBaseEmUso } from '../nucleo/mapas-base.js';
import { bus, camadaVetorial, state } from '../nucleo/aplicativo-estado.js';
import { configurarCache, ladrilho } from '../persistencia/ladrilhos.js';
import { ImageTile, TileLayer, XYZ } from '../../vendor/ol/ol.min.js';
import { criarMapaOl } from './mapa-ol.js';
import { camadaPmtiles } from './pmtiles-camada.js';
import { imagemDoBlob } from './ladrilho-imagem.js';

/**
 * Mapa (OpenLayers, mapa/mapa-ol.js): cria o mapa em #mapa, sem controle de zoom (a barra flutuante faz o zoom), com o mapa
 * base escolhido em Configurações > Mapa base (preferencias.mapaBase, entre os do aplicativo e os cadastrados: nucleo/mapas-base.js;
 * troca quando as preferências mudam, bus 'preferencias'; o crédito vai para o canto do mapa). A barra flutuante tem
 * zoom, nível, Ajustar (enquadra a camada vetorial selecionada na lista; sem ela, ou vazia, as camadas visíveis, a trilha e a
 * posição; e para de seguir a posição) e Minha posição (avisa a seção GPS pelo bus).
 * Um mapa base PMTiles (arquivo guardado no aparelho) vem de mapa/pmtiles-camada.js; com erro, avisa (notify) e fica sem
 * mapa base. Com o cache do mapa base ligado (Configurações > Mapa base, preferencias.cacheMapaBase), os ladrilhos passam por
 * persistencia/ladrilhos.js (rede primeiro; sem internet, a cópia guardada); desligado, o navegador os busca.
 * Recebe: { providers, defaultId, notify } (catalogos/provedores.js). Devolve: o mapa (mapa/mapa-ol.js), que o main.js entrega às outras seções.
 */
const BRASIL = [-74, -33.8, -34.7, 5.3];

/** Ladrilhos buscados um a um por persistencia/ladrilhos.js (rede primeiro, cópia guardada sem internet) */
const fonteComCache = ({ url, ...opcoes }) => {
    const endereco = (z, x, y) => url.replace('{a-c}', 'abc'[(x + y) % 3]).replace('{z}', z).replace('{x}', x).replace('{y}', y);
    return new ImageTile({ ...opcoes, loader: async (z, x, y) => imagemDoBlob(await ladrilho(endereco(z, x, y))) });
};

/** O mapa aberto, para os testes */
export let mapaAberto = null;

export function criarMapa({ providers, defaultId, notify = () => {} }) {
    const mapa = mapaAberto = criarMapaOl('mapa');
    mapa.enquadrar(BRASIL);

    /** Limites da camada vetorial selecionada na lista (a em edição, como está no desenho; a de consulta, os do arquivo), ou null */
    function limitesDaSelecionada() {
        const c = camadaVetorial(state.selecionada);
        if (!c) return null;
        if (c.consulta) return c.consulta.limites || null;
        return mapa.limitesDe(c.id === state.editando ? state.rascunho : c.feicoes);
    }

    /** Limites de tudo o que está no mapa (camadas visíveis, a camada em edição, trilha e posição), ou null */
    function limitesDoConteudo() {
        const pontos = [...state.trilha, ...(state.gps ? [state.gps] : [])].map(p => ({ geometry: { type: 'Point', coordinates: [p.lon, p.lat] } }));
        return mapa.limitesDe([...state.camadas.filter(c => c.visivel && c.id !== state.editando).flatMap(c => c.feicoes), ...state.rascunho, ...pontos]);
    }

    // mapa base: o escolhido nas preferências (ou o padrão do aplicativo)
    let base = null, emUso = '';
    function usarMapaBase() {
        const p = mapaBaseEmUso(listaMapasBase(providers, state.preferencias.mapasBase || []), state.preferencias.mapaBase, defaultId);
        const cache = state.preferencias.cacheMapaBase || { ligado: false, mb: 200 };
        configurarCache(cache);
        const chave = p ? [p.id, p.template, p.creditText, cache.ligado].join(' ') : '';
        if (chave === emUso) return;
        emUso = chave;
        if (base) mapa.ol.removeLayer(base);
        base = null;
        mapa.elemento.dataset.mapaBase = p ? p.id : '';
        if (p && p.pmtiles) {
            camadaPmtiles(p.id, p.creditText || p.name).then((c) => {
                if (emUso !== chave) return;   // trocou de mapa base enquanto abria
                base = c;
                mapa.ol.addLayer(base);
            }, (e) => notify(`Mapa base "${p.name}": ${e.message}`, 'erro'));
            return;
        }
        if (!p) return;
        const opcoes = { url: p.template.replace('{s}', '{a-c}'), maxZoom: 19, attributions: p.creditText || p.host, crossOrigin: 'anonymous' };
        base = new TileLayer({ source: cache.ligado ? fonteComCache(opcoes) : new XYZ(opcoes) });
        mapa.ol.addLayer(base);
    }
    usarMapaBase();
    bus.on('preferencias', usarMapaBase);

    // barra flutuante
    const nivel = byId('mapa-nivel');
    const mostrarNivel = () => { nivel.textContent = String(Math.round(mapa.zoom())); };
    mapa.ol.getView().on('change:resolution', mostrarNivel);
    mostrarNivel();
    byId('mapa-mais').addEventListener('click', () => mapa.aproximar(1));
    byId('mapa-menos').addEventListener('click', () => mapa.aproximar(-1));
    const ajustar = () => {
        bus.emit('parar-seguir');   // Minha posição deixa de seguir (gps/posicao.js), senão a próxima leitura desfaria o enquadramento
        const b = limitesDaSelecionada() || limitesDoConteudo();
        if (b) mapa.enquadrar(b, { padding: 24, maxZoom: 18 });
        else mapa.enquadrar(BRASIL);
    };
    byId('mapa-ajustar').addEventListener('click', ajustar);
    bus.on('ajustar', ajustar);
    byId('mapa-posicao').addEventListener('click', () => bus.emit('minha-posicao'));

    // a barra de pesquisa termina antes da barra de zoom: a largura desta vai para --mapa-zoom-largura (app.css)
    const zoom = document.querySelector('.mapa-flutuante');
    new ResizeObserver(() => byId('mapa').parentElement.style.setProperty('--mapa-zoom-largura', zoom.offsetWidth + 'px')).observe(zoom);
    return mapa;
}

import { rpOverview } from '../ui/elementos.js';
import { ensureMapFor, mapBad } from './tiles.js';
import { requestRefresh, state } from '../nucleo/aplicativo-estado.js';

/** O mapa sobre cada foto está ligado? */
export function mapEnabled() { const c = document.getElementById('map-check'); return !!(c && c.checked); }

/** Posicionamento e tamanho do mapa sobre a foto */
export function mapSettings() {
    return { pos: document.getElementById('map-position').value, size: parseFloat(document.getElementById('map-size').value) / 100 };
}

/** Largura (mm) do mapa numa página do relatório: a da página sem as margens. As medidas das camadas são em mm nesse mapa */
export const larguraNaPagina = () => state.reportDims.w - 20;

/** Identificação do desenho das camadas: muda com a lista, o estilo delas e a orientação da página */
export function mapKmlSig() { return state.kmlData ? state.kmlData.sig + '|' + larguraNaPagina() : ''; }

/** Mudança nas opções de mapa: refaz o mapa da foto selecionada e redesenha o relatório */
export function onMapChange() {
    if (state.settingsLoading) return;
    mapBad.clear();
    requestRefresh();
}

export function initMapControls() {
    ['map-check', 'map-base', 'map-position', 'map-zoom-photo']
        .forEach(id => document.getElementById(id).addEventListener('change', onMapChange));
    rpOverview.addEventListener('change', requestRefresh);
    ['coord-format', 'datetime-format'].forEach(id => document.getElementById(id).addEventListener('change', requestRefresh));
    document.getElementById('map-size').addEventListener('input', () => {
        document.getElementById('map-size-val').textContent = document.getElementById('map-size').value + '%';
        requestRefresh();
    });
    document.getElementById('map-zoom-photo').addEventListener('input', () => {
        document.getElementById('map-zoom-photo-val').textContent = document.getElementById('map-zoom-photo').value;
    });
    // ensureMapFor é usado para pré-carregar o mapa da foto selecionada quando o recurso é ligado
    document.getElementById('map-check').addEventListener('change', () => { if (state.activeExif) ensureMapFor(state.activeExif); });
}

import { onMapChange } from './controls.js';
import { state } from '../nucleo/aplicativo-estado.js';
import { parseVector, readVectorFile } from '#nucleo/vector/readers.js';
import { parteDoTipo, separarPorTipo } from '#nucleo/vector/por-tipo.js';
import { carregarGeopackage } from '#plataforma/catalogos/geopackage.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';

/** Camada de sobreposição de um arquivo lido (nucleo/vector/readers.js): o texto, que as definições guardam, e as feições, desenhadas
 *  nas cores do tema (mapas/draw.js). `parte`: as feições de um tipo só (nucleo/vector/por-tipo.js) */
export function criarCamada(file, text, { kind, sufixo, features }) {
    let minLa = 90, maxLa = -90, minLo = 180, maxLo = -180;
    features.forEach(f => (f.kind === 'point' ? [f.c] : f.kind === 'line' ? f.coords : f.rings.flat()).forEach(([la, lo]) => {
        minLa = Math.min(minLa, la); maxLa = Math.max(maxLa, la); minLo = Math.min(minLo, lo); maxLo = Math.max(maxLo, lo);
    }));
    return { file, text, tipo: kind, sufixo, data: { name: file.replace(/\.[^.]+$/, '') + sufixo, features, bounds: [[minLa, minLo], [maxLa, maxLo]], sig: file + sufixo + ':' + text.length + ':' + Date.now() } };
}

/** Camada das definições salvas ({ file, text, tipo }), relida do texto */
export const relerCamada = ({ file, text, tipo }) => criarCamada(file, text, parteDoTipo(parseVector(text, file), tipo));

/** Camadas carregadas (KML, KMZ, GeoJSON, GPKG), uma por tipo de feição do arquivo; state.kmlData reúne todas para o desenho e o enquadramento */
export const kmlLayers = [];

export function rebuildKml() {
    if (!kmlLayers.length) { state.kmlData = null; return; }
    let minLa = 90, maxLa = -90, minLo = 180, maxLo = -180;
    kmlLayers.forEach(l => {
        const bd = l.data.bounds;
        minLa = Math.min(minLa, bd[0][0]); maxLa = Math.max(maxLa, bd[1][0]);
        minLo = Math.min(minLo, bd[0][1]); maxLo = Math.max(maxLo, bd[1][1]);
    });
    state.kmlData = {
        name: kmlLayers.map(l => l.data.name).join(', '),
        features: kmlLayers.flatMap(l => l.data.features),
        bounds: [[minLa, minLo], [maxLa, maxLo]],
        sig: kmlLayers.map(l => l.data.sig).join('+')
    };
}

export function renderKmlList() {
    const list = document.getElementById('kml-list');
    document.getElementById('kml-count-label').textContent = 'Camadas (' + kmlLayers.length + ')';
    document.getElementById('kml-remove').disabled = !kmlLayers.length;
    list.innerHTML = '';
    if (!kmlLayers.length) { list.innerHTML = '<div class="queue-empty-msg">Nenhuma camada carregada.</div>'; return; }
    kmlLayers.forEach((l, i) => {
        const item = document.createElement('div');
        item.className = 'br-item queue-item';
        const nm = document.createElement('span');
        nm.className = 'queue-item-name';
        nm.textContent = (i + 1) + '. ' + l.file + l.sufixo + ' (' + l.data.features.length + ')';
        nm.title = l.file + l.sufixo;
        const rm = document.createElement('span');
        rm.className = 'queue-item-remove';
        rm.innerHTML = iconeHtml('trash-can');
        rm.title = 'Remover camada';
        rm.onclick = () => { kmlLayers.splice(i, 1); rebuildKml(); renderKmlList(); onMapChange(); };
        item.appendChild(nm);
        item.appendChild(rm);
        list.appendChild(item);
    });
}

export function initKml() {
    document.getElementById('kml-upload').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files);
        for (const file of files) {
            try {
                const { text, features } = await readVectorFile(file, carregarGeopackage);
                kmlLayers.push(...separarPorTipo(features).map(p => criarCamada(file.name, text, p)));
            } catch (err) {
                showToast('Não foi possível ler ' + file.name + ': ' + err.message, 'erro');
            }
        }
        e.target.value = '';
        rebuildKml();
        renderKmlList();
        onMapChange();
    });
    document.getElementById('kml-remove').addEventListener('click', () => {
        kmlLayers.length = 0;
        rebuildKml();
        renderKmlList();
        onMapChange();
    });
    renderKmlList();
}

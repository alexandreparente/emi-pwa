import { mapEnabled, onMapChange } from './controls.js';
import { bus, state } from '../nucleo/aplicativo-estado.js';
import { rpSecMaps } from '../ui/elementos.js';
import { parseVector, readVectorFile } from '#nucleo/vector/readers.js';
import { carregarGeopackage } from '#plataforma/catalogos/geopackage.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { initSelects } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';

/** Camada de sobreposição de um arquivo lido (nucleo/vector/readers.js): o texto, que as definições guardam, e as feições, desenhadas
 *  nas cores do tema (mapas/draw.js). Sem `features` (definições salvas), lê do texto. `secao`: nome da seção em que ela aparece ('' = todas) */
export function criarCamada(file, text, features = parseVector(text, file)) {
    let minLa = 90, maxLa = -90, minLo = 180, maxLo = -180;
    features.forEach(f => (f.kind === 'point' ? [f.c] : f.kind === 'line' ? f.coords : f.rings.flat()).forEach(([la, lo]) => {
        minLa = Math.min(minLa, la); maxLa = Math.max(maxLa, la); minLo = Math.min(minLo, lo); maxLo = Math.max(maxLo, lo);
    }));
    return { file, text, secao: '', data: { name: file.replace(/\.[^.]+$/, ''), features, bounds: [[minLa, minLo], [maxLa, maxLo]], sig: file + ':' + text.length + ':' + Date.now() } };
}

/** Camadas carregadas (KML, KMZ, GeoJSON, GPKG); state.kmlData reúne todas para o desenho e o enquadramento */
export const kmlLayers = [];

export function rebuildKml() { state.kmlData = reunir(kmlLayers); }

/** Camadas do mapa de uma seção: as dela e as de todas as seções; `secao` null (relatório sem seções) = todas as camadas */
export const camadasDaSecao = (secao) => (secao === null ? state.kmlData : reunir(kmlLayers.filter(l => !l.secao || l.secao === secao)));

/** Várias camadas num conjunto só, para o desenho e o enquadramento; null se não há nenhuma */
function reunir(camadas) {
    if (!camadas.length) return null;
    let minLa = 90, maxLa = -90, minLo = 180, maxLo = -180;
    camadas.forEach(l => {
        const bd = l.data.bounds;
        minLa = Math.min(minLa, bd[0][0]); maxLa = Math.max(maxLa, bd[1][0]);
        minLo = Math.min(minLo, bd[0][1]); maxLo = Math.max(maxLo, bd[1][1]);
    });
    return {
        name: camadas.map(l => l.data.name).join(', '),
        features: camadas.flatMap(l => l.data.features),
        bounds: [[minLa, minLo], [maxLa, maxLo]],
        sig: camadas.map(l => l.data.sig).join('+')
    };
}

/** Seções do relatório, na ordem dele (vazio sem "Agrupar imagens por subpasta"), lidas do último desenho */
const secoesDoRelatorio = () => [...new Set([...state.rotulosFotos.values()].map(r => r.secao).filter(Boolean))];
/** A escolha da seção vale com o relatório dividido em seções e um mapa que dependa delas: o da seção ou o da imagem */
const podeEscolherSecao = (secoes) => secoes.length > 0 && (rpSecMaps.checked || mapEnabled());

/** Caixa "Seção" de uma camada: Todas e as seções do relatório (a escolhida continua na lista mesmo sem imagens carregadas) */
function campoSecao(camada, i, secoes) {
    const campo = document.createElement('fieldset'), rotulo = document.createElement('label'), sel = document.createElement('select');
    campo.className = 'select-field camada-secao';
    campo.disabled = !podeEscolherSecao(secoes);
    sel.id = 'kml-secao-' + i;
    sel.dataset.brSelect = '';
    rotulo.htmlFor = sel.id;
    rotulo.textContent = 'Seção';
    const nomes = camada.secao && !secoes.includes(camada.secao) ? [...secoes, camada.secao] : secoes;
    sel.append(new Option('Todas', ''), ...nomes.map(s => new Option(s, s)));
    sel.value = camada.secao;
    sel.addEventListener('change', () => { camada.secao = sel.value; onMapChange(); });
    campo.append(rotulo, sel);
    return campo;
}

/** O que as caixas "Seção" mostram; a lista só é refeita quando isto muda, para não fechar a caixa aberta a cada desenho */
let secoesNaTela = '';
const situacaoDasSecoes = () => { const s = secoesDoRelatorio(); return JSON.stringify([s, podeEscolherSecao(s)]); };

export function renderKmlList() {
    const secoes = secoesDoRelatorio();
    secoesNaTela = situacaoDasSecoes();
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
        nm.textContent = (i + 1) + '. ' + l.file + ' (' + l.data.features.length + ')';
        nm.title = l.file;
        const rm = document.createElement('span');
        rm.className = 'queue-item-remove';
        rm.innerHTML = iconeHtml('trash-can');
        rm.title = 'Remover camada';
        rm.onclick = () => { kmlLayers.splice(i, 1); rebuildKml(); renderKmlList(); onMapChange(); };
        item.appendChild(nm);
        item.appendChild(rm);
        item.appendChild(campoSecao(l, i, secoes));
        list.appendChild(item);
    });
    initSelects(list);
}

export function initKml() {
    document.getElementById('kml-upload').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files);
        for (const file of files) {
            try {
                const { text, features } = await readVectorFile(file, carregarGeopackage);
                kmlLayers.push(criarCamada(file.name, text, features));
            } catch (err) {
                showToast('Não foi possível ler ' + file.name + ': ' + err.message, 'erro');
            }
        }
        e.target.value = '';
        rebuildKml();
        renderKmlList();
        onMapChange();
    });
    bus.on('fotos-rotuladas', () => { if (kmlLayers.length && situacaoDasSecoes() !== secoesNaTela) renderKmlList(); });
    document.getElementById('kml-remove').addEventListener('click', () => {
        kmlLayers.length = 0;
        rebuildKml();
        renderKmlList();
        onMapChange();
    });
    renderKmlList();
}

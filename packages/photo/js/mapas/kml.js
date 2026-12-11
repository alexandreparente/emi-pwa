import { onMapChange } from './controls.js';
import { state } from '../nucleo/aplicativo-estado.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { hexToRGBA } from '../nucleo/util/cor-formato.js';

/** Lê um KML (Point, LineString, Polygon, MultiGeometry) com os estilos básicos do arquivo */
export function parseKml(text, fileName) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('KML inválido');
    const txt = (el, tag) => { const n = el && el.getElementsByTagName(tag)[0]; return n ? n.textContent.trim() : ''; };
    const col = (h) => /^[0-9a-fA-F]{8}$/.test(h) ? { rgb: '#' + h.slice(6, 8) + h.slice(4, 6) + h.slice(2, 4), a: parseInt(h.slice(0, 2), 16) / 255 } : null;
    const styleOf = (el) => {
        const lc = col(txt(el.getElementsByTagName('LineStyle')[0], 'color'));
        const ps = el.getElementsByTagName('PolyStyle')[0];
        const pc = col(txt(ps, 'color'));
        const ic = col(txt(el.getElementsByTagName('IconStyle')[0], 'color'));
        return { line: lc && lc.rgb, fill: pc && hexToRGBA(pc.rgb, pc.a), noFill: txt(ps, 'fill') === '0', point: ic && ic.rgb };
    };
    const styles = {};
    Array.from(doc.getElementsByTagName('Style')).forEach(el => { const id = el.getAttribute('id'); if (id) styles['#' + id] = styleOf(el); });
    Array.from(doc.getElementsByTagName('StyleMap')).forEach(el => {
        const id = el.getAttribute('id');
        const n = Array.from(el.getElementsByTagName('Pair')).find(pr => txt(pr, 'key') === 'normal');
        if (id && n) styles['#' + id] = { ref: txt(n, 'styleUrl') };
    });
    const resolve = (pm) => {
        const inl = Array.from(pm.children).find(c => c.tagName === 'Style');
        let st = inl ? styleOf(inl) : styles[txt(pm, 'styleUrl')];
        if (st && st.ref) st = styles[st.ref];
        st = st || {};
        const line = st.line || '#e11d48';
        return { line, fill: st.noFill ? null : (st.fill || hexToRGBA(line, 0.2)), point: st.point || line };
    };
    const coords = (el) => txt(el, 'coordinates').split(/\s+/).map(t => t.split(',').map(Number))
        .filter(a => a.length >= 2 && isFinite(a[0]) && isFinite(a[1])).map(a => [a[1], a[0]]);
    const features = [];
    Array.from(doc.getElementsByTagName('Placemark')).forEach(pm => {
        const name = txt(pm, 'name'), style = resolve(pm);
        Array.from(pm.getElementsByTagName('Point')).forEach(g => { const c = coords(g); if (c.length) features.push({ type: 'point', name, style, c: c[0] }); });
        Array.from(pm.getElementsByTagName('LineString')).forEach(g => { const c = coords(g); if (c.length > 1) features.push({ type: 'line', name, style, c }); });
        Array.from(pm.getElementsByTagName('Polygon')).forEach(g => {
            const rings = Array.from(g.getElementsByTagName('LinearRing')).map(coords).filter(r => r.length > 2);
            if (rings.length) features.push({ type: 'poly', name, style, rings });
        });
    });
    if (!features.length) throw new Error('O KML não tem pontos, linhas ou polígonos.');
    let minLa = 90, maxLa = -90, minLo = 180, maxLo = -180;
    const eat = (c) => { minLa = Math.min(minLa, c[0]); maxLa = Math.max(maxLa, c[0]); minLo = Math.min(minLo, c[1]); maxLo = Math.max(maxLo, c[1]); };
    features.forEach(f => { if (f.type === 'point') eat(f.c); else if (f.type === 'line') f.c.forEach(eat); else f.rings.forEach(r => r.forEach(eat)); });
    return { name: txt(doc.getElementsByTagName('Document')[0] || doc.documentElement, 'name') || fileName, features,
             bounds: [[minLa, minLo], [maxLa, maxLo]], sig: fileName + ':' + text.length + ':' + Date.now() };
}

/** Camadas KML carregadas; state.kmlData reúne todas para o desenho e o enquadramento */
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
        features: [].concat(...kmlLayers.map(l => l.data.features)),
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
        nm.textContent = (i + 1) + '. ' + l.file + ' (' + l.data.features.length + ')';
        nm.title = l.file;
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
                const kmlText = await file.text();
                kmlLayers.push({ file: file.name, text: kmlText, data: parseKml(kmlText, file.name) });
            } catch (err) {
                showToast('Não foi possível ler ' + file.name + ': ' + err.message, 5000, 'erro');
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

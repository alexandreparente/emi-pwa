import { mapEnabled } from './controls.js';
import { mapWorldPx } from '../nucleo/geo/geo.js';
import { desenharBase } from './mapa-ol.js';
import { providerOf, sourceOrder, sourceSig } from '../catalogos/provedores.js';
import { state } from '../nucleo/aplicativo-estado.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';

/** Aviso de falha de rede já exibido? */
let mapWarned = false;

/** Miniaturas de mapa prontas, por coordenada: { canvas, pts } */
export const mapCanvasCache = new Map();

/** Provedores que falharam por completo nesta sessão (são pulados até algo mudar) */
export const mapBad = new Set();

function mapProviderOrder() {
    const all = sourceOrder();
    const good = all.filter(k => !mapBad.has(k));
    return good.length ? good : all;
}

/**
 * Monta um mapa de W×H px. Com zoom informado, centraliza no 1º ponto;
 * com zoom 0, enquadra todos os pontos. Retorna { canvas, pts, ok }.
 */
export async function buildMapCanvas(points, W, H, zoom, centerBox) {
    let z = zoom, cx, cy;
    // Enquadra as fotos; sem fotos, usa a extensão do KML
    const framePts = points.length ? points : (state.kmlData ? state.kmlData.bounds : []);
    const lats = framePts.map(p => p[0]), lons = framePts.map(p => p[1]);
    const box = (zz) => ({ a: mapWorldPx(Math.max(...lats), Math.min(...lons), zz), b: mapWorldPx(Math.min(...lats), Math.max(...lons), zz) });
    if (centerBox) {
        // Zoom fixo: centraliza no meio da extensão das fotos
        const { a, b } = box(z);
        cx = (a.x + b.x) / 2; cy = (a.y + b.y) / 2;
    } else {
        const c = mapWorldPx(points[0][0], points[0][1], z);
        cx = c.x; cy = c.y;
    }
    const ox = cx - W / 2, oy = cy - H / 2;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, W, H);
    let ok = false, used = null;
    for (const pk of mapProviderOrder()) {
        const provedor = providerOf(pk), base = document.createElement('canvas');
        base.width = W; base.height = H;
        ok = !!provedor && await desenharBase(base, { cx, cy, z }, provedor);
        if (ok) { used = pk; ctx.drawImage(base, 0, 0); break; }
        mapBad.add(pk);
    }
    if (!ok) mapBad.clear();
    const fs = Math.max(9, Math.round(W / 55));
    ctx.font = fs + 'px sans-serif';
    const txt = used ? providerOf(used).attr : '';
    const tw = ctx.measureText(txt).width;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(W - tw - fs, H - fs * 1.6, tw + fs, fs * 1.6);
    ctx.fillStyle = '#334155';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, W - tw - fs / 2, H - fs * 0.8);
    const pts = points.map(p => { const q = mapWorldPx(p[0], p[1], z); return { x: q.x - ox, y: q.y - oy }; });
    return { canvas, pts, ok, z, ox, oy };
}

export function mapKeyOf(exif) { return exif.latitude.toFixed(5) + ',' + exif.longitude.toFixed(5) + '|' + sourceSig() + '|z' + document.getElementById('map-zoom-photo').value; }

/** Garante a miniatura do mapa (zoom 16, 512 px) da foto, se o recurso estiver ativo */
export async function ensureMapFor(exif) {
    if (!mapEnabled() || !exif || exif.latitude == null || exif.longitude == null) return;
    const key = mapKeyOf(exif);
    if (mapCanvasCache.has(key)) return;
    try {
        const m = await buildMapCanvas([[exif.latitude, exif.longitude]], 512, 512, Number(document.getElementById('map-zoom-photo').value));
        if (m.ok) mapCanvasCache.set(key, m);
        else if (!mapWarned) { mapWarned = true; showToast('Não foi possível carregar o mapa. Verifique a internet e o mapa base escolhido (o servidor precisa permitir acesso entre sites, CORS).', 'erro'); }
    } catch (err) { console.warn('Mapa indisponível', err); }
}

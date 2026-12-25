import { mapEnabled } from './controls.js';
import { pontosNaVista } from '../nucleo/geo/geo.js';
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

/** Provedor em uso: o primeiro da ordem que não falhou */
export const provedorAtual = () => providerOf(mapProviderOrder()[0]);

/** Crédito do mapa base, no canto de baixo à direita */
export function desenharCredito(ctx, W, H, txt) {
    const fs = Math.max(9, Math.round(W / 55));
    ctx.font = fs + 'px sans-serif';
    const tw = ctx.measureText(txt).width;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(W - tw - fs, H - fs * 1.6, tw + fs, fs * 1.6);
    ctx.fillStyle = '#334155';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, W - tw - fs / 2, H - fs * 0.8);
}

/** Monta um mapa de W×H px na vista { lat, lon, z }: o mapa base e o crédito. Retorna { canvas, pts, ok, vista }; pts: `points` em px do mapa */
export async function buildMapCanvas(points, W, H, vista) {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, W, H);
    let ok = false, used = null;
    for (const pk of mapProviderOrder()) {
        const provedor = providerOf(pk), base = document.createElement('canvas');
        base.width = W; base.height = H;
        ok = !!provedor && await desenharBase(base, vista, provedor);
        if (ok) { used = pk; ctx.drawImage(base, 0, 0); break; }
        mapBad.add(pk);
    }
    if (!ok) mapBad.clear();
    desenharCredito(ctx, W, H, used ? providerOf(used).attr : '');
    return { canvas, pts: pontosNaVista(points, vista, W, H), ok, vista };
}

export function mapKeyOf(exif) { return exif.latitude.toFixed(5) + ',' + exif.longitude.toFixed(5) + '|' + sourceSig() + '|z' + document.getElementById('map-zoom-photo').value; }

/** Garante a miniatura do mapa (zoom 16, 512 px) da foto, se o recurso estiver ativo */
export async function ensureMapFor(exif) {
    if (!mapEnabled() || !exif || exif.latitude == null || exif.longitude == null) return;
    const key = mapKeyOf(exif);
    if (mapCanvasCache.has(key)) return;
    try {
        const m = await buildMapCanvas([[exif.latitude, exif.longitude]], 512, 512, { lat: exif.latitude, lon: exif.longitude, z: Number(document.getElementById('map-zoom-photo').value) });
        if (m.ok) mapCanvasCache.set(key, m);
        else if (!mapWarned) { mapWarned = true; showToast('Não foi possível carregar o mapa. Verifique a internet e o mapa base escolhido (o servidor precisa permitir acesso entre sites, CORS).', 'erro'); }
    } catch (err) { console.warn('Mapa indisponível', err); }
}

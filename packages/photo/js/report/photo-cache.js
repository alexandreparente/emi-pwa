import { lerMetadados, loadImage } from '../nucleo/fotos/exif-reader.js';
import { drawMapOverlay, renderMapPanel } from '../mapas/draw.js';
import { ensureMapFor, mapCanvasCache, mapKeyOf } from '../mapas/tiles.js';
import { fileKey } from '../nucleo/fotos/order.js';

/**
 * Cache por foto do relatório: URL do arquivo, metadados lidos uma única vez e, quando há
 * compressão ou mapa sobreposto, a versão processada.
 * chave (fileKey) -> { url, exif, c: { tag, url, size }, mp: { url } }
 * (mp: quadro do mapa como imagem própria, usado quando a foto é cortada para preencher o quadro)
 */
export const reportCache = new Map();

/** Libera as entradas de fotos que saíram da fila */
export function pruneCache(files) {
    const keys = new Set(files.map(fileKey));
    reportCache.forEach((v, k) => {
        if (keys.has(k)) return;
        URL.revokeObjectURL(v.url);
        if (v.c && v.c.url !== v.url) URL.revokeObjectURL(v.c.url);
        if (v.mp) URL.revokeObjectURL(v.mp.url);
        reportCache.delete(k);
    });
}

/**
 * Garante URL e metadados de todas as fotos.
 * @param {() => boolean} isStale  Retorna true se um desenho mais recente tornou este obsoleto
 * @returns {Promise<boolean>} false se ficou obsoleto
 */
export async function ensureEntries(files, isStale) {
    for (const f of files) {
        const k = fileKey(f);
        let e = reportCache.get(k);
        if (!e) { e = { url: URL.createObjectURL(f), exif: null }; reportCache.set(k, e); }
        if (!e.exif) {
            e.exif = await lerMetadados(f);
            if (isStale()) return false;
        }
    }
    return true;
}

/** Gera (ou descarta) o quadro do mapa da foto como imagem separada em e.mp */
async function updateMapPanel(e, wanted, mapColors, camadas) {
    let panel = null;
    if (wanted) {
        await ensureMapFor(e.exif);
        const cv = renderMapPanel(e.exif, mapColors, camadas);
        if (cv) {
            const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
            if (blob) panel = { url: URL.createObjectURL(blob) };
        }
    }
    if (e.mp) URL.revokeObjectURL(e.mp.url);
    e.mp = panel;
}

/**
 * Reduz a resolução ao necessário para o quadro, recodifica em JPEG e, se pedido, grava o mapa
 * sobre a foto. Fotos sem GPS (com mapa ligado e sem compressão) ficam como estão.
 * Com mapOverlay (foto cortada para preencher o quadro), o mapa não é gravado na foto: vira uma imagem
 * separada (e.mp) que a página posiciona sobre a área visível, para não ser cortado junto com a foto.
 * camadasDe(foto): camadas de sobreposição do mapa daquela foto, conforme a seção dela (mapas/kml.js), ou null.
 * @returns {Promise<{ok: boolean, origBytes: number, compBytes: number}>}
 */
export async function processPhotos(files, { level, mapOn, mapOverlay, mapSig, mapColors, camadasDe, cap, tagBase, isStale, onProgress }) {
    let origBytes = 0, compBytes = 0, n = 0;
    for (const f of files) {
        const camadas = mapOn ? camadasDe(f) : null;
        const tag = [tagBase, cap, mapSig, camadas ? camadas.sig : ''].join('|');
        const e = reportCache.get(fileKey(f));
        n++;
        if (!e.c || e.c.tag !== tag) {
            onProgress(n, files.length);
            let c = { tag, url: e.url, size: f.size };
            try {
                const hasGps = e.exif.latitude != null && e.exif.longitude != null;
                const bake = mapOn && hasGps && !mapOverlay;
                await updateMapPanel(e, mapOn && hasGps && mapOverlay, mapColors, camadas);
                if (!level && !bake) throw 'skip';
                const im = await loadImage(e.url);
                const k = Math.min(1, cap / Math.max(im.naturalWidth, im.naturalHeight));
                const cv = document.createElement('canvas');
                cv.width = Math.max(1, Math.round(im.naturalWidth * k));
                cv.height = Math.max(1, Math.round(im.naturalHeight * k));
                const ctx = cv.getContext('2d');
                ctx.drawImage(im, 0, 0, cv.width, cv.height);
                let hasMap = false;
                if (bake) {
                    await ensureMapFor(e.exif);
                    hasMap = mapCanvasCache.has(mapKeyOf(e.exif));
                    if (hasMap) drawMapOverlay(ctx, cv.width, cv.height, e.exif, mapColors, camadas);
                }
                const blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', level ? level.q : 0.92));
                if (blob && (hasMap || blob.size < f.size)) c = { tag, url: URL.createObjectURL(blob), size: blob.size };
            } catch (err) {
                if (err !== 'skip') console.warn('Falha ao processar', f.name, err);
            }
            if (isStale()) { if (c.url !== e.url) URL.revokeObjectURL(c.url); return { ok: false, origBytes, compBytes }; }
            if (e.c && e.c.url !== e.url) URL.revokeObjectURL(e.c.url);
            e.c = c;
        }
        origBytes += f.size;
        compBytes += e.c.size;
    }
    return { ok: true, origBytes, compBytes };
}

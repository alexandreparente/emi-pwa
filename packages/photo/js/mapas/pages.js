import { showHeadingCheck } from '../ui/elementos.js';
import { mapKmlSig } from './controls.js';
import { overviewCanvas } from './draw.js';
import { sourceSig } from '../catalogos/provedores.js';
import { state } from '../nucleo/aplicativo-estado.js';

const mapPageCache = new Map();

/** GPS zerado (nucleo/fotos/exif-reader.js): o Android tirou a localização das fotos ao entregá-las ao navegador */
const AVISO_GPS_ZERADO = 'As fotos têm GPS, mas a localização chegou zerada ao navegador: no celular, o sistema retira a localização das fotos escolhidas pelo seletor. Envie as fotos num arquivo .zip para manter a localização.';
const semGps = (exifs) => (exifs.some(x => x && x.gpsZerado) ? AVISO_GPS_ZERADO : 'Nenhuma foto com coordenadas GPS.');

/** Parte da assinatura do cache que identifica as cores do mapa */
export const colorsSig = (c) => c.marker.fill + c.marker.stroke;

/** Imagem do mapa geral: somente o enquadramento dos mapas de seção (sem os pontos das fotos) */
export async function overviewFramesInfo(frames, ow, oh, zoom, colors) {
    if (!frames.length) return { url: null, msg: 'Nenhuma foto com coordenadas GPS.', count: 0 };
    const sig = 'F' + frames.map(f => f.title + f.nw + f.se).join(';') + '|' + ow + 'x' + oh + '|' + colorsSig(colors) + '|' + mapKmlSig() + '|b' + sourceSig() + '|z' + zoom;
    let url = mapPageCache.get(sig);
    if (url === undefined) {
        const pts = [];
        frames.forEach(f => { pts.push(f.nw, f.se); });
        const r = await overviewCanvas(pts, ow, oh, zoom, null, frames, null, colors);
        const blob = r.ok ? await new Promise(res => r.canvas.toBlob(res, 'image/jpeg', 0.88)) : null;
        url = blob ? URL.createObjectURL(blob) : null;
        if (url) {
            mapPageCache.set(sig, url);
            if (mapPageCache.size > 40) { const k = mapPageCache.keys().next().value; URL.revokeObjectURL(mapPageCache.get(k)); mapPageCache.delete(k); }
        }
    }
    return { url, count: frames.length, msg: url ? '' : 'Não foi possível carregar o mapa. Verifique a internet e o mapa base escolhido (o servidor precisa permitir acesso entre sites, CORS).' };
}

/** Imagem de uma página de mapa de seção, com as fotos numeradas e o KML */
export async function mapPageInfo(exifs, ow, oh, zoom, nums, colors) {
    const pts = [], labels = [], heads = [];
    const useHd = showHeadingCheck.checked;   // opção "Azimute": o símbolo aponta a direção da foto
    exifs.forEach((x, i) => {
        if (x && x.latitude != null && x.longitude != null) {
            pts.push([x.latitude, x.longitude]);
            labels.push(nums ? nums[i] : null);
            heads.push(useHd && x.heading != null && !isNaN(x.heading) ? x.heading : null);
        }
    });
    if (!pts.length && !state.kmlData) return { url: null, msg: semGps(exifs), count: 0 };
    const sig = pts.join(';') + '|' + ow + 'x' + oh + '|' + colorsSig(colors) + '|' + mapKmlSig() + '|b' + sourceSig() + '|z' + zoom + '|' + (nums ? labels.join(',') : '') + '|h' + heads.join(',');
    let url = mapPageCache.get(sig);
    if (url === undefined) {
        const r = await overviewCanvas(pts, ow, oh, zoom, nums ? labels : null, null, heads, colors);
        const blob = r.ok ? await new Promise(res => r.canvas.toBlob(res, 'image/jpeg', 0.88)) : null;
        url = blob ? URL.createObjectURL(blob) : null;
        if (url) {
            mapPageCache.set(sig, url);
            if (mapPageCache.size > 40) { const k = mapPageCache.keys().next().value; URL.revokeObjectURL(mapPageCache.get(k)); mapPageCache.delete(k); }
        }
    }
    return { url, count: pts.length, msg: url ? '' : 'Não foi possível carregar o mapa. Verifique a internet e o mapa base escolhido (o servidor precisa permitir acesso entre sites, CORS).' };
}

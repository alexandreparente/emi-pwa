import { showHeadingCheck } from '../ui/elementos.js';
import { overviewCanvas } from './draw.js';
import { CHAVE_GERAL, vistaDoMapa } from './enquadramentos.js';
import { areaDaVista } from '../nucleo/geo/geo.js';
import { sourceSig } from '../catalogos/provedores.js';
import { state } from '../nucleo/aplicativo-estado.js';

const mapPageCache = new Map();

/** GPS zerado (nucleo/fotos/exif-reader.js): o Android tirou a localização das fotos ao entregá-las ao navegador */
const AVISO_GPS_ZERADO = 'As fotos têm GPS, mas a localização chegou zerada ao navegador: no celular, o sistema retira a localização das fotos escolhidas pelo seletor. Envie as fotos num arquivo .zip para manter a localização.';
const semGps = (exifs) => (exifs.some(x => x && x.gpsZerado) ? AVISO_GPS_ZERADO : 'Nenhuma foto com coordenadas GPS.');

/** Parte da assinatura do cache que identifica as cores do mapa */
export const colorsSig = (c) => c.marker.fill + c.marker.stroke;

const SEM_MAPA = 'Não foi possível carregar o mapa. Verifique a internet e o mapa base escolhido (o servidor precisa permitir acesso entre sites, CORS).';

/** Desenha um mapa (ou o tira do cache) e devolve o que a página e o ajuste (ajuste.js) usam; mapa = { chave, conteudo, vista, pontos, area } */
async function imagemDoMapa(mapa, count) {
    const { points, W, H, labels, frames, heads, colors, camadas } = mapa.conteudo;
    const sig = JSON.stringify([points, W, H, labels, frames, heads, mapa.vista, colorsSig(colors), camadas && camadas.sig, sourceSig()]);
    let url = mapPageCache.get(sig);
    if (url === undefined) {
        const r = await overviewCanvas(mapa.conteudo, mapa.vista);
        const blob = r.ok ? await new Promise(res => r.canvas.toBlob(res, 'image/jpeg', 0.88)) : null;
        url = blob ? URL.createObjectURL(blob) : null;
        if (url) {
            mapPageCache.set(sig, url);
            if (mapPageCache.size > 40) { const k = mapPageCache.keys().next().value; URL.revokeObjectURL(mapPageCache.get(k)); mapPageCache.delete(k); }
        }
    }
    return { url, count, msg: url ? '' : SEM_MAPA, mapa };
}

/** Coordenadas das fotos; sem nenhuma, os cantos das camadas do mapa */
const lugares = (exifs, camadas) => {
    const pts = exifs.filter(comGps).map(x => [x.latitude, x.longitude]);
    return pts.length ? pts : (camadas ? camadas.bounds : []);
};
const comGps = (x) => x && x.latitude != null && x.longitude != null;

/** Área (cantos NO e SE) do mapa de uma seção, para o mapa geral; null sem coordenadas */
export function quadroDaSecao(titulo, exifs, W, H, camadas) {
    const pontos = lugares(exifs, camadas);
    return pontos.length ? { title: titulo, ...areaDaVista(vistaDoMapa(titulo, pontos, W, H), W, H) } : null;
}

/** Imagem do mapa geral: somente o enquadramento dos mapas de seção (sem os pontos das fotos), com todas as camadas */
export async function overviewFramesInfo(frames, exifs, W, H, colors) {
    if (!frames.length) return { url: null, msg: 'Nenhuma foto com coordenadas GPS.', count: 0 };
    const pontos = lugares(exifs, state.kmlData), area = frames.flatMap(f => [f.nw, f.se]);
    return imagemDoMapa({ chave: CHAVE_GERAL, pontos, area, vista: vistaDoMapa(CHAVE_GERAL, pontos, W, H, area),
        conteudo: { points: [], W, H, labels: null, frames, heads: null, colors, camadas: state.kmlData } }, frames.length);
}

/** Imagem de uma página de mapa de seção, com as fotos numeradas e as camadas da seção (mapas/kml.js) */
export async function mapPageInfo(titulo, exifs, W, H, nums, colors, camadas) {
    const points = [], labels = [], heads = [];
    const useHd = showHeadingCheck.checked;   // opção "Azimute": o símbolo aponta a direção da foto
    exifs.forEach((x, i) => {
        if (!comGps(x)) return;
        points.push([x.latitude, x.longitude]);
        labels.push(nums ? nums[i] : null);
        heads.push(useHd && x.heading != null && !isNaN(x.heading) ? x.heading : null);
    });
    const pontos = lugares(exifs, camadas);
    if (!pontos.length) return { url: null, msg: semGps(exifs), count: 0 };
    return imagemDoMapa({ chave: titulo, pontos, area: pontos, vista: vistaDoMapa(titulo, pontos, W, H),
        conteudo: { points, W, H, labels: nums ? labels : null, frames: null, heads, colors, camadas } }, points.length);
}

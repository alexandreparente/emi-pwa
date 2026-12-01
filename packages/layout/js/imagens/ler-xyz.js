import { warpMalha } from '../nucleo/raster/warp.js';
import { defUtm } from '../nucleo/raster/crs.js';
import { METADE, TAM, RAIO, resolucao, planejar, contaBlocos, urlDoBloco, retanguloMercator } from '../nucleo/raster/xyz.js';

/**
 * Lê um mapa base XYZ para o quadro de um mapa UTM: baixa os blocos (fetch), monta o mosaico (canvas) e reprojeta
 * para o UTM (warpMalha). A matemática dos blocos está em nucleo/raster/xyz.js.
 * @param {object} o
 * @param {string} o.modelo endereço dos blocos
 * @param {{x0,y0,x1,y1}} o.quadro quadro do mapa em UTM
 * @returns {Promise<{rgba:Uint8ClampedArray, dw:number, dh:number, z:number}>}
 */
export async function lerXyz({ modelo, quadro, zona, sul, dw, dh, metodo = 'bilinear', onStatus = () => {}, proj4 = globalThis.proj4, fetchFn = fetch }) {
    const utm = defUtm(zona, sul);
    const paraGeo = proj4(utm, 'EPSG:4326'), paraMerc = proj4(utm, 'EPSG:3857');
    const ret = retanguloMercator(quadro, (e, n) => { const [lon, lat] = paraGeo.forward([e, n]); return { lon, lat }; });
    const resDest = (quadro.x1 - quadro.x0) / dw;   // m por pixel do destino (≈ m de Mercator ao longo do equador; sobra um pouco)
    const b = planejar(ret, resDest * Math.cos(Math.atan(Math.sinh(((ret[1] + ret[3]) / 2) / RAIO))), 64);
    const cv = document.createElement('canvas'); cv.width = (b.x1 - b.x0 + 1) * TAM; cv.height = (b.y1 - b.y0 + 1) * TAM;
    const g = cv.getContext('2d', { willReadFrequently: true });
    let feitos = 0; const total = contaBlocos(b);
    const jobs = [];
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) jobs.push((async () => {
        const r = await fetchFn(urlDoBloco(modelo, b.z, x, y));
        if (!r.ok) throw new Error('servidor de blocos respondeu HTTP ' + r.status);
        const bmp = await createImageBitmap(await r.blob());
        g.drawImage(bmp, (x - b.x0) * TAM, (y - b.y0) * TAM);
        onStatus(`Baixando blocos (${++feitos}/${total})…`);
    })());
    await Promise.all(jobs);
    const img = g.getImageData(0, 0, cv.width, cv.height), res = resolucao(b.z);
    const gt = { x0: -METADE + b.x0 * TAM * res, y0: METADE - b.y0 * TAM * res, dx: res, dy: -res };
    onStatus('Reprojetando…');
    const out = warpMalha(img.data, cv.width, cv.height, gt, [quadro.x0, quadro.y0, quadro.x1, quadro.y1], dw, dh, (e, n) => paraMerc.forward([e, n]), 16, metodo);
    return { rgba: out, dw, dh, z: b.z };
}

import { createXYZ, getPointResolution } from '#nucleo/vendor/ol-ladrilhos/ol-ladrilhos.min.js';

/**
 * Mapa base XYZ (blocos de 256 px em Web Mercator) como imagem de fundo de um mapa UTM.
 * Baixa só os blocos que cobrem o quadro, monta um mosaico e reprojeta para o UTM pela malha esparsa (warpMalha).
 * Aqui fica só a escolha dos blocos, pela grade do OpenLayers (testável no Node); baixar, montar e reprojetar ficam em imagens/ler-xyz.js.
 */
export const TAM = 256;
const ZOOM_MAX = 19;
const grade = createXYZ({ tileSize: TAM, maxZoom: ZOOM_MAX });

/**
 * Blocos que cobrem um retângulo em Web Mercator [xmin, ymin, xmax, ymax], no menor zoom cuja resolução é igual ou melhor que
 * `resDesejada` (m do terreno por pixel), reduzido até caber em `maxBlocos`.
 * @returns {{z:number, x0:number, x1:number, y0:number, y1:number, oeste:number, norte:number, res:number}} colunas x0..x1,
 *   linhas y0..y1, canto noroeste dos blocos e m por pixel, em Web Mercator
 */
export function planejar(r, resDesejada, maxBlocos = 64) {
    const res = getPointResolution('EPSG:3857', resDesejada, [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]);
    let z = grade.getZForResolution(res, -1), b = grade.getTileRangeForExtentAndZ(r, z);
    while (b.getWidth() * b.getHeight() > maxBlocos && z > 0) b = grade.getTileRangeForExtentAndZ(r, --z);
    const [oeste, , , norte] = grade.getTileCoordExtent([z, b.minX, b.minY]);
    return { z, x0: b.minX, x1: b.maxX, y0: b.minY, y1: b.maxY, oeste, norte, res: grade.getResolution(z) };
}

/** Endereço de um bloco: {z} {x} {y} e {s} (a, b ou c) */
export const urlDoBloco = (modelo, z, x, y) => modelo.replace('{s}', 'abc'[(x + y) % 3]).replace('{z}', z).replace('{x}', x).replace('{y}', y);

/** Retângulo Mercator que cobre o quadro UTM (amostra as bordas, por causa da convergência); paraMercator([e, n]) → [x, y] */
export function retanguloMercator(q, paraMercator) {
    const xs = [], ys = [];
    for (let i = 0; i <= 4; i++) for (const p of [[q.x0 + (q.x1 - q.x0) * i / 4, q.y0], [q.x0 + (q.x1 - q.x0) * i / 4, q.y1], [q.x0, q.y0 + (q.y1 - q.y0) * i / 4], [q.x1, q.y0 + (q.y1 - q.y0) * i / 4]]) {
        const m = paraMercator(p); xs.push(m[0]); ys.push(m[1]);
    }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

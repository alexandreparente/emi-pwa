/**
 * Mapa base XYZ (blocos de 256 px em Web Mercator) como imagem de fundo de um mapa UTM.
 * Baixa só os blocos que cobrem o quadro, monta um mosaico e reprojeta para o UTM pela malha esparsa (warpMalha).
 * Aqui fica só a matemática dos blocos (pura, testável no Node); baixar, montar e reprojetar ficam em imagens/ler-xyz.js.
 */
export const RAIO = 6378137, METADE = Math.PI * RAIO, TAM = 256, ZOOM_MAX = 19;
export const resolucao = (z) => 2 * METADE / (TAM * 2 ** z);          // m por pixel

export function mercator(lon, lat) {
    const y = Math.min(85.0511, Math.max(-85.0511, lat));
    return [RAIO * lon * Math.PI / 180, RAIO * Math.log(Math.tan(Math.PI / 4 + y * Math.PI / 360))];
}

/** Menor zoom cuja resolução é igual ou melhor que `res` (m/px), limitado a [0, ZOOM_MAX] */
export const zoomPara = (res) => Math.max(0, Math.min(ZOOM_MAX, Math.ceil(Math.log2(2 * METADE / (TAM * res)))));

/** Blocos (colunas x0..x1, linhas y0..y1) que cobrem um retângulo em Mercator [xmin, ymin, xmax, ymax] */
export function blocosDoRetangulo(r, z) {
    const n = 2 ** z, res = resolucao(z), lim = (v) => Math.min(n - 1, Math.max(0, v));
    return { z, x0: lim(Math.floor((r[0] + METADE) / res / TAM)), x1: lim(Math.floor((r[2] + METADE) / res / TAM)),
        y0: lim(Math.floor((METADE - r[3]) / res / TAM)), y1: lim(Math.floor((METADE - r[1]) / res / TAM)) };
}
export const contaBlocos = (b) => (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1);

/** Escolhe o zoom pela resolução desejada, reduzindo-o até caber em `maxBlocos` */
export function planejar(r, resDesejada, maxBlocos = 64) {
    let z = zoomPara(resDesejada), b = blocosDoRetangulo(r, z);
    while (contaBlocos(b) > maxBlocos && z > 0) { z--; b = blocosDoRetangulo(r, z); }
    return b;
}

/** Endereço de um bloco: {z} {x} {y} e {s} (a, b ou c) */
export const urlDoBloco = (modelo, z, x, y) => modelo.replace('{s}', 'abc'[(x + y) % 3]).replace('{z}', z).replace('{x}', x).replace('{y}', y);

/** Retângulo Mercator que cobre o quadro UTM (amostra as bordas, por causa da convergência) */
export function retanguloMercator(q, fromUtm) {
    const xs = [], ys = [];
    for (let i = 0; i <= 4; i++) for (const [e, n] of [[q.x0 + (q.x1 - q.x0) * i / 4, q.y0], [q.x0 + (q.x1 - q.x0) * i / 4, q.y1], [q.x0, q.y0 + (q.y1 - q.y0) * i / 4], [q.x1, q.y0 + (q.y1 - q.y0) * i / 4]]) {
        const g = fromUtm(e, n), m = mercator(g.lon, g.lat); xs.push(m[0]); ys.push(m[1]);
    }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

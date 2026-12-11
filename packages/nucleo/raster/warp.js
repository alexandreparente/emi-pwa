/**
 * Reamostragem de imagem georreferenciada para a grade de uma moldura. Puro e sem DOM: roda no Node, num Worker ou na página.
 *
 * Convenção: imagem "norte para cima"; `gt` = { x0, y0, dx, dy } com o canto superior esquerdo da
 * imagem e o tamanho do pixel (dy negativo). O centro do pixel (i, j) fica em x0 + (i + 0,5)·dx.
 */
import { clamp } from '../util/numeros.js';

/**
 * Reamostragem com projeção diferente entre destino e origem, usando uma MALHA esparsa em vez de
 * projetar pixel a pixel: só os nós de uma grade (n×n células) passam por `fwd`; dentro de cada
 * célula a posição na imagem de origem é interpolada linearmente. Em moldura de mapa o erro é
 * sub-pixel e o custo cai ordens de grandeza (proj4 roda ~n² vezes, não milhões).
 * @param {Uint8ClampedArray|Uint8Array} src RGBA, sw×sh
 * @param {{x0:number,y0:number,dx:number,dy:number}} gt georreferência da origem
 * @param {[number,number,number,number]} bbox [xmin, ymin, xmax, ymax] do destino (m)
 * @param {(e:number, n:number) => [number, number]} fwd destino → coordenadas do CRS da origem
 * @param {number} [n] células por lado da malha
 * @param {'vizinho'|'bilinear'|'bicubica'} [metodo] interpolação de cada pixel de saída (ver `amostrar`)
 */
export function warpMalha(src, sw, sh, gt, bbox, dw, dh, fwd, n = 16, metodo = 'bilinear') {
    if (src.length !== sw * sh * 4) throw new Error('src deve ter sw*sh*4 bytes');
    const out = new Uint8ClampedArray(dw * dh * 4);
    percorrerMalha(sw, sh, gt, bbox, dw, dh, fwd, n, (fc, fr, p) => amostrar(src, sw, sh, fc, fr, out, p * 4, metodo));
    return out;
}

/**
 * Como `warpMalha`, para uma banda só em ponto flutuante (composições e índices): `src` é Float32Array sw×sh, com NaN
 * onde não há dado. Devolve Float32Array dw×dh, com NaN fora da imagem. 'bicubica' é feita como bilinear (um índice
 * não deve ganhar halo).
 */
export function warpBanda(src, sw, sh, gt, bbox, dw, dh, fwd, n = 16, metodo = 'bilinear') {
    if (src.length !== sw * sh) throw new Error('src deve ter sw*sh valores');
    const out = new Float32Array(dw * dh).fill(NaN);
    percorrerMalha(sw, sh, gt, bbox, dw, dh, fwd, n, (fc, fr, p) => { out[p] = amostrarBanda(src, sw, sh, fc, fr, metodo); });
    return out;
}

/**
 * A malha esparsa comum aos dois: chama `fn(fc, fr, p)` para cada pixel p do destino que cai dentro da origem, com
 * (fc, fr) = coluna e linha na origem (centro do pixel = 0).
 */
function percorrerMalha(sw, sh, gt, bbox, dw, dh, fwd, n, fn) {
    if (!(sw > 0 && sh > 0 && dw > 0 && dh > 0) || !gt.dx || !gt.dy) throw new Error('Dimensões ou tamanho de pixel inválidos');
    const [xmin, ymin, xmax, ymax] = bbox;
    const nx = Math.max(1, Math.min(n, dw)), ny = Math.max(1, Math.min(n, dh));
    // nós: coluna/linha de origem (em pixels, centro do pixel = 0) para cada nó do destino
    const C = new Float64Array((nx + 1) * (ny + 1)), R = new Float64Array((nx + 1) * (ny + 1));
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const e = xmin + (i / nx) * (xmax - xmin), nn = ymax - (j / ny) * (ymax - ymin);
        const [x, y] = fwd(e, nn);
        C[j * (nx + 1) + i] = (x - gt.x0) / gt.dx - 0.5;
        R[j * (nx + 1) + i] = (y - gt.y0) / gt.dy - 0.5;
    }
    for (let j = 0; j < dh; j++) {
        const v = ((j + 0.5) / dh) * ny, cj = Math.min(ny - 1, Math.floor(v)), tv = v - cj;
        for (let i = 0; i < dw; i++) {
            const u = ((i + 0.5) / dw) * nx, ci = Math.min(nx - 1, Math.floor(u)), tu = u - ci;
            const a = cj * (nx + 1) + ci, b = a + 1, c = a + nx + 1, d = c + 1;
            const w0 = (1 - tu) * (1 - tv), w1 = tu * (1 - tv), w2 = (1 - tu) * tv, w3 = tu * tv;
            const fc = w0 * C[a] + w1 * C[b] + w2 * C[c] + w3 * C[d];
            const fr = w0 * R[a] + w1 * R[b] + w2 * R[c] + w3 * R[d];
            if (!(fc >= -0.5 && fr >= -0.5 && fc <= sw - 0.5 && fr <= sh - 0.5)) continue;
            fn(fc, fr, j * dw + i);
        }
    }
}

/** Valor da banda em (fc, fr): vizinho, ou bilinear só com os vizinhos que têm dado (NaN quando nenhum tem) */
export function amostrarBanda(src, sw, sh, fc, fr, metodo = 'bilinear') {
    if (metodo === 'vizinho') return src[clamp(Math.round(fr), 0, sh - 1) * sw + clamp(Math.round(fc), 0, sw - 1)];
    const cc = clamp(fc, 0, sw - 1), rr = clamp(fr, 0, sh - 1);
    const c0 = Math.floor(cc), r0 = Math.floor(rr), c1 = Math.min(c0 + 1, sw - 1), r1 = Math.min(r0 + 1, sh - 1);
    const tc = cc - c0, tr = rr - r0;
    const w = [(1 - tc) * (1 - tr), tc * (1 - tr), (1 - tc) * tr, tc * tr];
    const v = [src[r0 * sw + c0], src[r0 * sw + c1], src[r1 * sw + c0], src[r1 * sw + c1]];
    let soma = 0, peso = 0;
    for (let q = 0; q < 4; q++) if (!Number.isNaN(v[q])) { soma += w[q] * v[q]; peso += w[q]; }
    return peso > 1e-6 ? soma / peso : NaN;
}

/** Pesos de Catmull-Rom (bicúbica, a = -0,5) para as quatro amostras em -1, 0, +1 e +2 */
const pesosCubicos = (t) => { const t2 = t * t, t3 = t2 * t; return [-0.5 * t3 + t2 - 0.5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + 0.5 * t, 0.5 * t3 - 0.5 * t2]; };

/**
 * Cor do ponto (fc, fr) — coluna e linha em pixels da origem, com o centro do pixel em 0 — gravada em `out[o..o+3]`.
 * Todos os métodos trabalham com alfa pré-multiplicado, para a borda transparente não escurecer a imagem.
 *  - vizinho: copia o pixel mais próximo (não cria cores novas; serrilha ao ampliar);
 *  - bilinear: média ponderada dos 4 pixels vizinhos (suave);
 *  - bicubica: Catmull-Rom sobre 16 pixels (mais nítida; pode formar um leve halo em bordas muito contrastantes).
 */
export function amostrar(src, sw, sh, fc, fr, out, o, metodo = 'bilinear') {
    if (metodo === 'vizinho') {
        const k = (clamp(Math.round(fr), 0, sh - 1) * sw + clamp(Math.round(fc), 0, sw - 1)) * 4;
        out[o] = src[k]; out[o + 1] = src[k + 1]; out[o + 2] = src[k + 2]; out[o + 3] = src[k + 3];
        return;
    }
    let alpha = 0, r = 0, g = 0, b = 0;
    if (metodo === 'bicubica') {
        const c0 = Math.floor(fc), r0 = Math.floor(fr), wx = pesosCubicos(fc - c0), wy = pesosCubicos(fr - r0);
        for (let j = 0; j < 4; j++) {
            const row = clamp(r0 - 1 + j, 0, sh - 1) * sw;
            for (let i = 0; i < 4; i++) {
                const k = (row + clamp(c0 - 1 + i, 0, sw - 1)) * 4, w = wx[i] * wy[j], a = src[k + 3];
                alpha += w * a; r += w * src[k] * a; g += w * src[k + 1] * a; b += w * src[k + 2] * a;
            }
        }
    } else {
        const cc = clamp(fc, 0, sw - 1), rr = clamp(fr, 0, sh - 1);
        const c0 = Math.floor(cc), r0 = Math.floor(rr), c1 = Math.min(c0 + 1, sw - 1), r1 = Math.min(r0 + 1, sh - 1);
        const tc = cc - c0, tr = rr - r0;
        const w = [(1 - tc) * (1 - tr), tc * (1 - tr), (1 - tc) * tr, tc * tr];
        const idx = [(r0 * sw + c0) * 4, (r0 * sw + c1) * 4, (r1 * sw + c0) * 4, (r1 * sw + c1) * 4];
        for (let q = 0; q < 4; q++) { const a = src[idx[q] + 3]; alpha += w[q] * a; r += w[q] * src[idx[q]] * a; g += w[q] * src[idx[q] + 1] * a; b += w[q] * src[idx[q] + 2] * a; }
    }
    if (alpha > 0) { out[o] = Math.round(r / alpha); out[o + 1] = Math.round(g / alpha); out[o + 2] = Math.round(b / alpha); }
    out[o + 3] = Math.round(alpha);   // Uint8ClampedArray limita a 0–255
}

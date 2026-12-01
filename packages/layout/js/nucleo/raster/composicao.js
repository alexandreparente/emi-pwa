import { analisarFormula } from './expressao.js';

/**
 * Pixels das composições: bandas já lidas na grade do quadro (cog.js `lerBanda`, Float32Array com NaN onde não há
 * dado) → RGBA 8 bits, como o de `lerRecorte`. Puro e sem DOM.
 *  - RGB: três bandas, cada uma esticada de 2 % a 98 % dos próprios valores (como o QGIS faz por padrão);
 *  - índice: a fórmula da receita, pixel a pixel, pintada numa rampa de cores entre `min` e `max`.
 * Pixel sem dado em alguma banda (ou com resultado NaN) fica transparente.
 */

/** Limites 2 %–98 % dos valores com dado (amostra de até ~20 mil pixels) */
export function limitesEsticamento(v, inf = 0.02, sup = 0.98) {
    const amo = [], passo = Math.max(1, Math.floor(v.length / 20000));
    for (let p = 0; p < v.length; p += passo) if (!Number.isNaN(v[p])) amo.push(v[p]);
    if (!amo.length) return [0, 1];
    amo.sort((a, b) => a - b);
    const lo = amo[Math.floor((amo.length - 1) * inf)], hi = amo[Math.floor((amo.length - 1) * sup)];
    return [lo, hi > lo ? hi : lo + 1e-9];
}

/** RGBA de três bandas (Float32Array do mesmo tamanho) */
export function combinarRgb([r, g, b]) {
    const npx = r.length, out = new Uint8ClampedArray(npx * 4);
    const lims = [r, g, b].map(v => limitesEsticamento(v));
    const esc = (v, [lo, hi]) => Math.round((v - lo) * 255 / (hi - lo));
    for (let p = 0, o = 0; p < npx; p++, o += 4) {
        const vr = r[p], vg = g[p], vb = b[p];
        if (Number.isNaN(vr) || Number.isNaN(vg) || Number.isNaN(vb)) continue;
        out[o] = esc(vr, lims[0]); out[o + 1] = esc(vg, lims[1]); out[o + 2] = esc(vb, lims[2]); out[o + 3] = 255;
    }
    return out;
}

const rgbDeHex = (h) => { const s = String(h).replace('#', ''); const n = parseInt(s.length === 3 ? s.replace(/./g, c => c + c) : s, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

/** Tabela de 256 cores (RGB) interpolando as `cores` (hex) igualmente espaçadas */
export function rampa(cores) {
    const cs = (cores && cores.length ? cores : ['#000000', '#ffffff']).map(rgbDeHex);
    if (cs.length === 1) cs.push(cs[0]);
    const t = new Uint8ClampedArray(256 * 3);
    for (let i = 0; i < 256; i++) {
        const x = i / 255 * (cs.length - 1), k = Math.min(cs.length - 2, Math.floor(x)), f = x - k;
        for (let c = 0; c < 3; c++) t[i * 3 + c] = Math.round(cs[k][c] + (cs[k + 1][c] - cs[k][c]) * f);
    }
    return t;
}

/**
 * RGBA de um índice. @param {{formula:string, min:number, max:number, cores:string[]}} receita
 * @param {Object<string, Float32Array>} bandas valores de cada nome usado na fórmula
 */
export function combinarIndice(receita, bandas) {
    const f = analisarFormula(receita.formula);
    if (!f.ok) throw new Error(f.erro);
    const faltam = f.nomes.filter(n => !bandas[n]);
    if (faltam.length) throw new Error('Faltam as bandas ' + faltam.join(', '));
    const npx = bandas[f.nomes[0]].length, out = new Uint8ClampedArray(npx * 4);
    const tab = rampa(receita.cores), min = Number(receita.min), max = Number(receita.max), amp = (max - min) || 1;
    const vals = {};
    for (let p = 0, o = 0; p < npx; p++, o += 4) {
        for (const n of f.nomes) vals[n] = bandas[n][p];
        const v = f.avaliar(vals);
        if (!Number.isFinite(v)) continue;
        const i = Math.max(0, Math.min(255, Math.round((v - min) / amp * 255))) * 3;
        out[o] = tab[i]; out[o + 1] = tab[i + 1]; out[o + 2] = tab[i + 2]; out[o + 3] = 255;
    }
    return out;
}

/**
 * RGBA da diferença de duas datas (dNBR, dNDVI): o índice da receita calculado em cada data, antes − depois (positivo é
 * perda: queima, desmatamento), pintado na rampa `receita.diferenca` ({ min, max, cores }).
 * @param {Object<string, Float32Array>} antes bandas da cena mais antiga  @param {Object<string, Float32Array>} depois da mais nova
 */
export function combinarDiferenca(receita, antes, depois) {
    if (!receita.diferenca) throw new Error(`A composição ${receita.nome} não forma diferença`);
    const f = analisarFormula(receita.formula);
    if (!f.ok) throw new Error(f.erro);
    const faltam = f.nomes.filter(n => !antes[n] || !depois[n]);
    if (faltam.length) throw new Error('Faltam as bandas ' + faltam.join(', '));
    const npx = antes[f.nomes[0]].length, out = new Uint8ClampedArray(npx * 4);
    const { min, max, cores } = receita.diferenca, tab = rampa(cores), amp = (max - min) || 1;
    const va = {}, vd = {};
    for (let p = 0, o = 0; p < npx; p++, o += 4) {
        for (const n of f.nomes) { va[n] = antes[n][p]; vd[n] = depois[n][p]; }
        const v = f.avaliar(va) - f.avaliar(vd);
        if (!Number.isFinite(v)) continue;
        const i = Math.max(0, Math.min(255, Math.round((v - min) / amp * 255))) * 3;
        out[o] = tab[i]; out[o + 1] = tab[i + 1]; out[o + 2] = tab[i + 2]; out[o + 3] = 255;
    }
    return out;
}

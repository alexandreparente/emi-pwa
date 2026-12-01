/** Escolha de escala, grade e barra de escala. Funções puras. */

/** Intervalo da grade (m) por denominador; usado quando o modelo não define o seu */
export const GRADE_PADRAO = { 1000: 100, 2000: 200, 2500: 250, 5000: 500, 10000: 500, 25000: 1000, 50000: 2000, 100000: 5000, 250000: 10000 };

/** Extensão no terreno (m) de um lado de `mm` milímetros na escala 1:den */
export const groundMeters = (mm, den) => mm * den / 1000;

/**
 * Escolhe a maior escala (menor denominador) em que a caixa dos dados, com margem, cabe na moldura.
 * @param {{x0,y0,x1,y1}} bbox caixa dos dados em metros
 * @param {number} wmm largura do mapa na moldura (mm)
 * @param {number} hmm altura do mapa (mm)
 * @param {number[]} escalas denominadores permitidos
 * @param {number} margem fração de folga em cada lado (0,1 = 10 %)
 * @returns {{den:number, overflow:boolean}} overflow = nem a menor escala comporta os dados
 */
export function chooseScale(bbox, wmm, hmm, escalas, margem = 0.1) {
    const list = escalas.slice().sort((a, b) => a - b);
    const w = (bbox.x1 - bbox.x0) * (1 + 2 * margem), h = (bbox.y1 - bbox.y0) * (1 + 2 * margem);
    for (const den of list) {
        if (w <= groundMeters(wmm, den) && h <= groundMeters(hmm, den)) return { den, overflow: false };
    }
    return { den: list[list.length - 1], overflow: true };
}

/** Caixa (m) exibida na moldura, centrada em `center`, para a escala dada */
export function frameBox(center, wmm, hmm, den) {
    const w = groundMeters(wmm, den), h = groundMeters(hmm, den);
    return { x0: center[0] - w / 2, x1: center[0] + w / 2, y0: center[1] - h / 2, y1: center[1] + h / 2 };
}

/** Valores múltiplos de `step` dentro de [a, b] */
export function gridTicks(a, b, step) {
    const out = [];
    for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
    return out;
}

/** Maior valor "redondo" (1, 2 ou 5 × 10^k) que não passa de `max` */
export function niceFloor(max) {
    if (!(max > 0)) return 0;
    const p = Math.pow(10, Math.floor(Math.log10(max)));
    const m = max / p;
    return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
}

/** Unidades por mantissa: a barra de 3 × 10^k m tem 3 unidades, a de 8 × 10^k tem 4... */
const SEGS = { 1: 5, 2: 4, 3: 3, 4: 4, 5: 5, 6: 3, 8: 4 };

/**
 * Barra de escala: comprimento total redondo (m) cuja barra no papel fica entre `minMm` e `maxMm`, dividido em unidades de
 * valor redondo. Prefere os valores mais redondos (1, 2 ou 5 × 10^k), o maior que couber no intervalo; se nenhum cair nele,
 * tenta também 3, 4, 6 e 8 × 10^k; se ainda assim nada couber, vale o maior que não passa de `maxMm`.
 * @returns {{total:number, segs:number, step:number, mm:number}}
 */
export function scaleBar(den, maxMm = 40, minMm = 0) {
    const doMm = (t) => t * 1000 / den;
    const candidatos = (mants) => {
        const out = [], kMax = Math.ceil(Math.log10(Math.max(groundMeters(maxMm, den), 1e-6))) + 1;
        for (let k = kMax; k >= kMax - 6; k--) mants.forEach(m => out.push(m * Math.pow(10, k)));
        return out.sort((a, b) => b - a);
    };
    const dentro = (mants) => candidatos(mants).find(t => doMm(t) <= maxMm + 1e-9 && doMm(t) >= minMm - 1e-9);
    const total = dentro([1, 2, 5]) || dentro([1, 2, 3, 4, 5, 6, 8]) || niceFloor(groundMeters(maxMm, den));
    const mant = Math.round(total / Math.pow(10, Math.floor(Math.log10(total || 1))));
    const segs = SEGS[mant] || (mant >= 5 ? 5 : mant >= 2 ? 4 : 5);
    return { total, segs, step: total / segs, mm: doMm(total) };
}

/** Lista de escalas numéricas: denominadores inteiros positivos, sem repetição, em ordem crescente */
export function sanitizeEscalas(lista) {
    const v = Array.isArray(lista) ? lista.map(Number).filter(n => Number.isInteger(n) && n > 0) : [];
    return [...new Set(v)].sort((a, b) => a - b);
}

/**
 * Grade e moldura dos mapas (bloco Mapa e bloco Mapa de localização). Funções puras que devolvem SVG em milímetros.
 * `p` é o prefixo das classes: "mp" (mapa principal) ou "lc" (localização); a cor vem do tema (css/report.css).
 */
export const GRADES = [['solida', 'Sólida'], ['tracejada', 'Tracejada'], ['cruz', 'Cruz']];
export const MOLDURAS = [['zebra', 'Zebra'], ['nautica', 'Náutica'], ['tiques-internos', 'Marcas de tique internos'], ['tiques-externos', 'Marcas de tique externos']];
export const GRADE_PADRAO = 'solida', MOLDURA_PADRAO = 'tiques-externos';

export const gradeDe = (v) => (GRADES.some(g => g[0] === v) ? v : GRADE_PADRAO);
export const molduraDe = (v) => (MOLDURAS.some(m => m[0] === v) ? v : MOLDURA_PADRAO);

const TIQUE = 1, FAIXA_ZEBRA = 1, FAIXA_NAUTICA = 1.6, CRUZ = 1.2;
/** Largura (mm) que a moldura ocupa fora do quadro (a faixa ou o tique externo) */
export const larguraMoldura = (tipo) => ({ zebra: FAIXA_ZEBRA, nautica: FAIXA_NAUTICA, 'tiques-externos': TIQUE }[molduraDe(tipo)] || 0);
/** Folga extra (mm) que os rótulos das coordenadas, fora do quadro, precisam para não encostar na moldura */
export const folgaRotulos = (tipo) => ({ zebra: FAIXA_ZEBRA, nautica: FAIXA_NAUTICA, 'tiques-externos': 0.5 }[molduraDe(tipo)] || 0);

const n = (v) => (Math.round(v * 1000) / 1000).toString();

/** Linhas da grade nas posições `xs` (verticais) e `ys` (horizontais), dentro do retângulo [x0,y0,w,h] */
export function gradeSvg(tipo, p, x0, y0, w, h, xs, ys) {
    const t = gradeDe(tipo), x1 = x0 + w, y1 = y0 + h;
    if (t === 'cruz') {
        let d = '';
        xs.forEach(x => ys.forEach(y => { d += `M${n(x - CRUZ)} ${n(y)}L${n(x + CRUZ)} ${n(y)}M${n(x)} ${n(y - CRUZ)}L${n(x)} ${n(y + CRUZ)}`; }));
        return d ? `<path class="${p}-grid" d="${d}"/>` : '';
    }
    const tr = t === 'tracejada' ? ' stroke-dasharray="1.4 .9"' : '';
    return xs.map(x => `<line class="${p}-grid"${tr} x1="${n(x)}" y1="${n(y0)}" x2="${n(x)}" y2="${n(y1)}"/>`).join('')
        + ys.map(y => `<line class="${p}-grid"${tr} x1="${n(x0)}" y1="${n(y)}" x2="${n(x1)}" y2="${n(y)}"/>`).join('');
}

/**
 * Divide [a,b] em trechos nas posições `cortes` (ordenadas); cada trecho é subdividido em `sub` partes (proporcional
 * ao trecho típico). Devolve [início, fim, índice]: o índice conta a partir do corte que antecede a parte (módulo `sub`),
 * e no trecho inicial, parcial, termina alinhado ao primeiro corte.
 */
function trechos(a, b, cortes, sub) {
    const pts = [a, ...cortes.filter(c => c > a + 0.01 && c < b - 0.01).sort((u, v) => u - v), b];
    const tip = pts.length > 2 ? pts[2] - pts[1] : b - a;
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
        const k = Math.max(1, Math.round(sub * (pts[i + 1] - pts[i]) / tip)), ini = i === 0 && pts.length > 2 ? ((sub - k) % sub + sub) % sub : 0;
        for (let j = 0; j < k; j++) out.push([pts[i] + (pts[i + 1] - pts[i]) * j / k, pts[i] + (pts[i + 1] - pts[i]) * (j + 1) / k, (ini + j) % sub]);
    }
    return out;
}

/**
 * Moldura do quadro [x0,y0,w,h]. `xs`/`ys` são as posições (mm) das linhas da grade, usadas para os tiques e para
 * os trechos da faixa. Zebra: um trecho por intervalo, preto e branco. Náutica (carta náutica / NOA): faixa de caixas,
 * quatro por intervalo (duas lisas e duas com barra preta no meio), tique mais longo em cada coordenada e linha externa.
 */
export function molduraSvg(tipo, p, x0, y0, w, h, xs, ys) {
    const t = molduraDe(tipo), x1 = x0 + w, y1 = y0 + h;
    if (t === 'tiques-externos' || t === 'tiques-internos') {
        const s = t === 'tiques-externos' ? -1 : 1;
        let d = '';
        xs.forEach(x => { d += `M${n(x)} ${n(y0)}L${n(x)} ${n(y0 + s * TIQUE)}M${n(x)} ${n(y1)}L${n(x)} ${n(y1 - s * TIQUE)}`; });
        ys.forEach(y => { d += `M${n(x0)} ${n(y)}L${n(x0 + s * TIQUE)} ${n(y)}M${n(x1)} ${n(y)}L${n(x1 - s * TIQUE)} ${n(y)}`; });
        return d ? `<path class="${p}-tq" d="${d}"/>` : '';
    }
    const nau = t === 'nautica', bw = nau ? FAIXA_NAUTICA : FAIXA_ZEBRA;
    const tx = trechos(x0, x1, xs, nau ? 4 : 1), ty = trechos(y0, y1, ys, nau ? 4 : 1);
    const barra = bw * 0.36;   // espessura da barra preta das caixas náuticas
    const r = (x, y, ww, hh, i, lado) => {
        if (!nau) return `<rect class="${p}-${i % 2 ? 'zw' : 'zk'}" x="${n(x)}" y="${n(y)}" width="${n(ww)}" height="${n(hh)}"/>`;
        let o = `<rect class="${p}-zb" x="${n(x)}" y="${n(y)}" width="${n(ww)}" height="${n(hh)}"/>`;
        if (i >= 2) o += lado === 'h' ? `<rect class="${p}-zk" x="${n(x)}" y="${n(y + (hh - barra) / 2)}" width="${n(ww)}" height="${n(barra)}"/>` : `<rect class="${p}-zk" x="${n(x + (ww - barra) / 2)}" y="${n(y)}" width="${n(barra)}" height="${n(hh)}"/>`;
        return o;
    };
    let o = '';
    tx.forEach(([a, b, i], k) => { const j = nau ? i : k; o += r(a, y0 - bw, b - a, bw, j, 'h') + r(a, y1, b - a, bw, j, 'h'); });
    ty.forEach(([a, b, i], k) => { const j = nau ? i : k; o += r(x0 - bw, a, bw, b - a, j, 'v') + r(x1, a, bw, b - a, j, 'v'); });
    o += `<rect class="${p}-zs" x="${n(x0 - bw)}" y="${n(y0 - bw)}" width="${n(w + 2 * bw)}" height="${n(h + 2 * bw)}"/>`;
    if (nau) {   // tique longo em cada coordenada, atravessando a faixa
        let d = '';
        xs.forEach(x => { d += `M${n(x)} ${n(y0)}L${n(x)} ${n(y0 - bw - 0.6)}M${n(x)} ${n(y1)}L${n(x)} ${n(y1 + bw + 0.6)}`; });
        ys.forEach(y => { d += `M${n(x0)} ${n(y)}L${n(x0 - bw - 0.6)} ${n(y)}M${n(x1)} ${n(y)}L${n(x1 + bw + 0.6)} ${n(y)}`; });
        if (d) o += `<path class="${p}-tq" d="${d}"/>`;
    }
    return o;
}

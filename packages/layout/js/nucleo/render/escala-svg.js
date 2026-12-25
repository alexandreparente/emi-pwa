import { n3 } from '#nucleo/util/numeros.js';
import { scaleBar } from '../geo/scale.js';

/**
 * Barra de escala gráfica em SVG (mm). O modelo (itens/escalas/escalas.json) descreve só o desenho da unidade:
 * os dois quadros que se alternam (`quadros`, cada um um preenchimento ou uma lista de faixas de cima para baixo),
 * ou o tipo "degrau", mais linha de base, marcas e posição dos rótulos. A extensão define o comprimento no papel, as
 * unidades (marcas em todas elas), os traços (espessura única, classes .sb-box e .sb-ln) e as subdivisões:
 * `subdiv` > 0 divide a primeira unidade, a da esquerda, em `subdiv` partes.
 */
const MARGEM = 6, ALTURA = 10, Y_BASE = 3.6;
const classeDe = (f) => (/^#[0-9a-f]{6}$/i.test(f) ? '' : ' sb-f-' + f);
const estiloDe = (f) => (/^#[0-9a-f]{6}$/i.test(f) ? ` style="fill:${f}"` : '');

/** Modelo de escala `id` no catálogo `escalas` ({ lista, padrao }, em state.escalasGraficas); sem ele, o padrão ou o primeiro */
export function modeloEscala(escalas, id) {
    const lista = (escalas && escalas.lista) || [];
    return lista.find(e => e.id === id) || lista.find(e => e.id === escalas.padrao) || lista[0];
}

/** SVG da barra de 1:`den` com o desenho de `m` (um modelo de modeloEscala) */
export function scaleBarSvg(den, maxMm = 40, m = null, subdiv = 0, minMm = 0) {
    if (!m) return '';
    const b = scaleBar(den, maxMm, minMm), unid = b.mm / b.segs, w = b.mm + 2 * MARGEM;
    const X = (v) => n3(MARGEM + v * unid);   // v em unidades
    const txt = (x, y, t) => `<text class="sb-t" text-anchor="middle" x="${x}" y="${y}">${t}</text>`;
    const ln = (x1, y1, x2, y2) => `<line class="sb-ln" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    // células do desenho: a primeira unidade, dividida em `subdiv` partes, e as demais; a alternância dos quadros é contínua
    const cel = [];
    const sub = Math.max(0, Math.min(10, Math.round(subdiv) || 0));
    if (sub > 0) for (let k = 0; k < sub; k++) cel.push({ x0: k / sub, x1: (k + 1) / sub });
    for (let i = sub > 0 ? 1 : 0; i < b.segs; i++) cel.push({ x0: i, x1: i + 1 });
    // números e marcas, ambos acima do desenho: desce tudo para os números não saírem do quadro
    const dy = (m.rotulos || '').endsWith('cima') && m.marcas === 'cima' ? 1.6 : 0, H_SVG = ALTURA + dy;
    const p = [`<svg class="sb" xmlns="http://www.w3.org/2000/svg" width="${n3(w)}mm" height="${H_SVG}mm" viewBox="0 0 ${n3(w)} ${H_SVG}"><g transform="translate(0 ${dy})">`];
    let yTop = Y_BASE, yBot = Y_BASE;

    if (m.tipo === 'degrau') {
        // linha que alterna entre o nível alto e o baixo, com verticais nas junções e riscos nas pontas
        const alto = 2.6, baixo = 3.8, d = baixo - alto;
        const nivel = (k) => (k % 2 ? baixo : alto);
        let path = `M${X(0)} ${n3(alto + d)}V${alto}`;
        cel.forEach((c, k) => { if (k) path += `V${nivel(k)}`; path += `H${X(c.x1)}`; });
        path += `V${n3(nivel(cel.length - 1) + d)}`;
        p.push(`<path class="sb-box" d="${path}"/>`);
        yTop = alto; yBot = baixo + d;
    } else {
        const quadros = (m.quadros || []).map(q => (Array.isArray(q) ? q : [q]));
        const faixas = Math.max(1, ...quadros.map(q => q.length)), fh = faixas > 1 ? 1.2 : 1.6, H = fh * faixas, y0 = 4 - H / 2;
        const visivel = quadros.some(q => q.some(f => f !== 'nenhum'));
        if (visivel) {
            // células vizinhas com o mesmo preenchimento viram uma só peça (sem fios claros entre elas)
            for (let j = 0; j < faixas; j++) {
                let k = 0;
                while (k < cel.length) {
                    const f = (quadros[k % 2] || [])[j] || 'nenhum';
                    let e = k;
                    while (e + 1 < cel.length && ((quadros[(e + 1) % 2] || [])[j] || 'nenhum') === f) e++;
                    if (f !== 'nenhum') p.push(`<rect class="sb-seg${classeDe(f)}"${estiloDe(f)} x="${X(cel[k].x0)}" y="${n3(y0 + j * fh)}" width="${n3((cel[e].x1 - cel[k].x0) * unid)}" height="${n3(fh)}"/>`);
                    k = e + 1;
                }
            }
            for (let j = 0; j < faixas; j++) p.push(`<rect class="sb-box" x="${X(0)}" y="${n3(y0 + j * fh)}" width="${n3(b.mm)}" height="${n3(fh)}"/>`);
            yTop = y0; yBot = y0 + H;
        }
    }
    if (m.linhaBase) p.push(ln(X(0), Y_BASE, X(b.segs), Y_BASE));

    // marcas em todas as unidades (e, mais curtas, nas subdivisões)
    const pos = [...Array(b.segs + 1).keys()];
    if (m.marcas === 'cima' || m.marcas === 'baixo') {
        const cima = m.marcas === 'cima', ref = cima ? yTop : yBot, dir = cima ? -1 : 1;
        pos.forEach(i => p.push(ln(X(i), n3(ref), X(i), n3(ref + dir * 1.4))));
        for (let k = 1; k < sub; k++) p.push(ln(X(k / sub), n3(ref), X(k / sub), n3(ref + dir * 0.8)));
    }
    // rótulos
    const rot = (i) => Math.round(i * b.step * 1000) / 1000;
    const emCima = (m.rotulos || '').endsWith('cima');
    const y = emCima ? yTop - (m.marcas === 'cima' ? 1.4 : 0) - 0.8 : yBot + (m.marcas === 'baixo' ? 1.4 : 0) + 2.2;
    (m.rotulos || '').startsWith('extremos') ? [0, b.segs].forEach(i => p.push(txt(X(i), n3(y), rot(i)))) : pos.forEach(i => p.push(txt(X(i), n3(y), rot(i))));
    p.push(txt(n3(MARGEM + b.mm / 2), ALTURA - 0.8, 'Metros'));
    p.push('</g></svg>');
    return p.join('');
}

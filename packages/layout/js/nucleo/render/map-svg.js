import { esc } from '../util/texto.js';
import { n3 } from '#nucleo/util/numeros.js';
import { gridTicks } from '../geo/scale.js';
import { estiloSvg, pontoSvg } from '#nucleo/vector/estilo-camada.js';
import { gradeSvg, molduraSvg, folgaRotulos } from './moldura.js';
import { reconciliar } from '../camadas/camadas-ordem.js';
import { estiloFixaDe } from '../camadas/estilo-fixas.js';

/**
 * Moldura de mapa em SVG, em milímetros do papel (viewBox = tamanho real). A aparência vem das
 * classes (`.mp-*`) do CSS do tema; as camadas (de arquivo e fixas) levam o estilo da própria camada (estilo.js).
 * @param {object} doc documento calculado (layout/compute.js)
 * @param {object} fr retângulo da moldura (layout/geometry.js); `quadroImagem`: quadro em que a imagem de fundo foi lida, se for outro (mapa sendo movido)
 * @param {{imagemUrl?:string, pendente?:string, grade?:string, moldura?:string, municipios?:number[][][][], estiloFixas?:object}} [opt] estiloFixas: estilo editado das camadas fixas (estilo-fixas.js); municipios: polígonos da divisão municipal (anéis em UTM); grade: solida|tracejada|cruz; moldura: zebra|nautica|tiques-internos|tiques-externos
 */
export function mapSvg(doc, fr, opt = {}) {
    const q = fr.quadro || doc.quadro, den = fr.escala || doc.escala, grade = fr.grade || doc.grade;
    const mg = fr.margem, mw = fr.mapW, mh = fr.mapH;
    const X = (e) => mg + (e - q.x0) * 1000 / den;
    const Y = (n) => mg + (q.y1 - n) * 1000 / den;
    const path = (rings) => rings.map(r => 'M' + r.map(([e, n]) => n3(X(e)) + ' ' + n3(Y(n))).join('L') + 'Z').join('');
    const out = [];
    const clip = 'clip' + Math.random().toString(36).slice(2, 8);
    out.push(`<svg class="mp" xmlns="http://www.w3.org/2000/svg" width="${n3(fr.w)}mm" height="${n3(fr.svgH)}mm" viewBox="0 0 ${n3(fr.w)} ${n3(fr.svgH)}">`);
    out.push(`<defs><clipPath id="${clip}"><rect x="${mg}" y="${mg}" width="${n3(mw)}" height="${n3(mh)}"/></clipPath></defs>`);
    out.push(`<rect class="mp-bg" x="${mg}" y="${mg}" width="${n3(mw)}" height="${n3(mh)}"/>`);
    const qi = fr.quadroImagem || q;
    if (opt.imagemUrl) out.push(`<g clip-path="url(#${clip})"><g class="mp-conteudo"><image href="${esc(opt.imagemUrl)}" x="${n3(X(qi.x0))}" y="${n3(Y(qi.y1))}" width="${n3(mw)}" height="${n3(mh)}" preserveAspectRatio="none"/></g></g>`);

    // .mp-conteudo: o que se desloca dentro do quadro ao mover o mapa (ui/ajuste-mapa.js)
    out.push(`<g clip-path="url(#${clip})"><g class="mp-conteudo">`);
    const eT = gridTicks(q.x0, q.x1, grade), nT = gridTicks(q.y0, q.y1, grade);
    const aberto = (pts) => 'M' + pts.map(([e, n]) => n3(X(e)) + ' ' + n3(Y(n))).join('L');
    const caixas = [];
    const dentro = (x, y) => x >= mg && x <= mg + mw && y >= mg && y <= mg + mh;
    const cruza = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

    // Cada item da ordem das camadas (card 1; de baixo para cima): camada de arquivo, divisão municipal, vértices ou centróide
    const estMun = estiloFixaDe(opt.estiloFixas, '@municipios'), estVert = estiloFixaDe(opt.estiloFixas, '@vertices'), estCent = estiloFixaDe(opt.estiloFixas, '@centroide');
    const itens = {
        '@municipios': () => (opt.municipios || []).forEach(rings => out.push(`<path class="lim-municipal" style="${estiloSvg(estMun, 'poligono')}" fill-rule="evenodd" d="${path(rings)}"/>`)),
        '@vertices': () => {
            // Vértices e rótulos (posição de cada rótulo escolhida para não sobrepor os já colocados)
            doc.areas.forEach(a => a.vertices.forEach(v => {
                const x = X(v.e), y = Y(v.n);
                if (!dentro(x, y)) return;
                out.push(pontoSvg(estVert.ponto, x, y, estVert.tamanho, estVert));
                const t = String(v.ponto), w = t.length * 1.3 + .3, h = 2.2;
                const cand = [[1, -h - .1], [-1 - w, -h - .1], [1, .2], [-1 - w, .2], [-w / 2, -h - .9], [-w / 2, 1], [1.4, -h / 2], [-1.4 - w, -h / 2]];
                let box = null;
                for (const [dx, dy] of cand) {
                    const b = { x: x + dx, y: y + dy, w, h };
                    if (dentro(b.x, b.y) && dentro(b.x + w, b.y + h) && !caixas.some(c => cruza(b, c))) { box = b; break; }
                }
                box = box || { x: x + cand[0][0], y: y + cand[0][1], w, h };
                caixas.push(box);
                out.push(`<text class="mp-vlabel" x="${n3(box.x)}" y="${n3(box.y + h * .85)}">${esc(t)}</text>`);
            }));
        },
        '@centroide': () => {
            // o centroide só existe para camada principal de polígonos
            const cx = X(doc.centroide.e), cy = Y(doc.centroide.n);
            if (doc.temCentroide) out.push(pontoSvg(estCent.ponto, cx, cy, estCent.tamanho, estCent));
        }
    };
    const camadas = new Map((doc.camadas || []).map(c => [c.id, c]));
    const desenhaCamada = (c) => {
        c.poligonos.forEach(rings => out.push(`<path style="${estiloSvg(c.estilo, 'poligono')}" fill-rule="evenodd" d="${path(rings)}"/>`));
        c.linhas.forEach(pts => out.push(`<path style="${estiloSvg(c.estilo, 'linha')}" d="${aberto(pts)}"/>`));
        c.pontos.forEach(([e, n]) => out.push(pontoSvg(c.estilo.ponto, X(e), Y(n), c.estilo.tamanho, c.estilo)));
    };
    // de baixo para cima; a grade fica por cima das camadas (preenchimentos opacos não a escondem) e dos itens que estão
    // abaixo da camada mais alta, e por baixo dos vértices e do centróide que estão acima dela
    const seq = [...(doc.ordem || reconciliar(null, doc.camadas || []))].reverse();
    let ultimaCamada = -1;
    seq.forEach((id, i) => { if (id === '@municipios' || camadas.has(id)) ultimaCamada = i; });
    seq.forEach((id, i) => {
        if (camadas.has(id)) desenhaCamada(camadas.get(id)); else if (itens[id]) itens[id]();
        if (i === ultimaCamada) out.push(gradeSvg(opt.grade, 'mp', mg, mg, mw, mh, eT.map(X), nT.map(Y)));
    });
    out.push('</g></g>');

    // Rótulos da grade fora do quadro e moldura (a moldura em faixa empurra os rótulos para fora)
    const off = folgaRotulos(opt.moldura);
    eT.forEach(e => {
        const x = n3(X(e));
        out.push(`<text class="mp-tick" text-anchor="middle" x="${x}" y="${mg - 1.2 - off}">${e}</text><text class="mp-tick" text-anchor="middle" x="${x}" y="${mg + mh + 3 + off}">${e}</text>`);
    });
    nT.forEach(n => {
        const y = n3(Y(n));
        out.push(`<text class="mp-tick" text-anchor="middle" transform="translate(${mg - 1.2 - off} ${y}) rotate(-90)">${n}</text><text class="mp-tick" text-anchor="middle" transform="translate(${mg + mw + 3 + off} ${y}) rotate(-90)">${n}</text>`);
    });
    out.push(`<rect class="mp-border" x="${mg}" y="${mg}" width="${n3(mw)}" height="${n3(mh)}"/>`);
    out.push(molduraSvg(opt.moldura, 'mp', mg, mg, mw, mh, eT.map(X), nT.map(Y)));
    if (opt.pendente) out.push(`<text class="mp-pending" x="${mg + 2}" y="${mg + 4}">${esc(opt.pendente)}</text>`);
    out.push('</svg>');
    return out.join('');
}


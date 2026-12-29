import { contornoPonto, corComAlfa, RAIO_INTERNO } from './estilo-camada.js';

/**
 * O estilo resolvido de uma camada (estilo-camada.js) para desenho em canvas, com o mesmo aspecto dos símbolos SVG. `k`: pixels do
 * canvas por unidade das medidas do estilo. Puro: recebe o contexto do canvas de quem chama.
 */

/** Traço de polígonos e linhas, com os nomes das opções do Stroke do OpenLayers */
export function tracoCanvas(e, k = 1) {
    const width = e.largura * k;
    return { color: e.opacTraco < 1 ? corComAlfa(e.stroke, e.opacTraco) : e.stroke, width, lineDash: e.dash ? e.dash.map(v => v * width) : undefined, lineCap: e.dash ? e.cap : 'round', lineJoin: 'round' };
}

/** Símbolo de ponto centrado em (x, y) */
export function desenharPonto(ctx, x, y, e, k = 1) {
    const r = e.tamanho * k, pts = contornoPonto(e.ponto, r), cheia = ctx.globalAlpha, opacidade = (v = 1) => { ctx.globalAlpha = cheia * v; };
    ctx.save();
    ctx.beginPath();
    if (pts) { pts.forEach(([a, b]) => ctx.lineTo(x + a, y + b)); ctx.closePath(); } else ctx.arc(x, y, r, 0, 2 * Math.PI);
    opacidade(e.opacPonto); ctx.fillStyle = e.fillPonto; ctx.fill();
    opacidade(e.opacTraco); ctx.setLineDash([]); ctx.lineJoin = 'round'; ctx.lineWidth = e.larguraPonto * k; ctx.strokeStyle = e.stroke; ctx.stroke();
    if (e.ponto === 'circulo-ponto') { ctx.beginPath(); ctx.arc(x, y, r * RAIO_INTERNO, 0, 2 * Math.PI); ctx.fillStyle = e.stroke; ctx.fill(); }
    ctx.restore();
}

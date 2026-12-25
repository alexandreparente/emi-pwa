import { showHeadingCheck } from '../ui/elementos.js';
import { mapEnabled, mapSettings } from './controls.js';
import { layoutMarkers, mapWorldPx } from '../nucleo/geo/geo.js';
import { buildMapCanvas, mapCanvasCache, mapKeyOf } from './tiles.js';
import { state } from '../nucleo/aplicativo-estado.js';
import { hexToRGBA } from '../nucleo/util/cor-formato.js';

const sat = (hex) => {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const mx = Math.max(r, g, b);
    return mx ? (mx - Math.min(r, g, b)) / mx : 0;
};

/**
 * Cores dos mapas a partir do estilo lido (report/estilo.js), que vêm do CSS do tema:
 * - marker: círculo das fotos (preenchimento = cor da tabela, contorno = cor do texto);
 * - overlay: linhas e polígonos (traço na cor mais "colorida" entre texto e tabela;
 *   preenchimento na cor da tabela, transparente).
 * @returns {{marker: {fill: string, stroke: string}, overlay: {line: string, fill: string}}}
 */
export function mapColorsOf(style) {
    const bg = style.mapFillColor, text = style.mapTextColor;
    return {
        marker: { fill: bg, stroke: text },
        overlay: { line: sat(text) >= sat(bg) ? text : bg, fill: hexToRGBA(bg, 0.25) }
    };
}

function drawMapMarker(ctx, x, y, r, col, label, heading) {
    ctx.save();
    if (heading != null) {
        // Seta externa apontando o azimute (0° = norte, sentido horário): contorno e miolo
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(heading * Math.PI / 180);
        // Seta sólida na cor da borda do círculo; a base é um arco concêntrico ao círculo (afastamento 1,21 r; altura da seta 0,65 r)
        const R0 = 1.21 * r, TIP = 1.86 * r, th = Math.asin(0.61 / 1.21);
        ctx.beginPath();
        ctx.moveTo(0, -TIP);
        ctx.lineTo(R0 * Math.sin(th), -R0 * Math.cos(th));
        ctx.arc(0, 0, R0, -Math.PI / 2 + th, -Math.PI / 2 - th, true);
        ctx.closePath();
        ctx.fillStyle = col.stroke;
        ctx.fill();
        ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = col.fill;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * (label != null ? 0.14 : 0.35));
    ctx.strokeStyle = col.stroke;
    ctx.stroke();
    if (label != null) {
        const t = String(label);
        ctx.font = 'bold ' + Math.round(r * (t.length > 2 ? 0.95 : 1.15)) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = col.stroke;
        ctx.fillText(t, x, y + r * 0.06);
    }
    ctx.restore();
}

/** Desenha os círculos das fotos (posições calculadas por layoutMarkers) com linhas até os pontos reais */
function drawPointMarkers(ctx, pts, r, colors, labels, heads) {
    const col = colors.marker, ov = colors.overlay;
    const items = layoutMarkers(pts, r, ctx.canvas.width, ctx.canvas.height);
    ctx.save();
    ctx.lineCap = 'round';
    items.filter(q => q.moved).forEach(q => {
        const p = pts[q.i];
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
        ctx.lineWidth = Math.max(1.5, r * 0.16); ctx.strokeStyle = ov.line; ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, r * 0.28), 0, Math.PI * 2);
        ctx.fillStyle = ov.line; ctx.fill();
    });
    ctx.restore();
    items.sort((a, b) => a.i - b.i).forEach(q => drawMapMarker(ctx, q.x, q.y, r, col, labels ? labels[q.i] : null, heads ? heads[q.i] : null));
}

/** Desenha o quadro do mapa (miniatura, KML, borda e círculo da foto) com o canto superior esquerdo em (x, y) e lado sz */
function drawMapPanel(ctx, x, y, sz, exif, colors, m) {
    const col = colors.marker;
    ctx.save();
    ctx.drawImage(m.canvas, x, y, sz, sz);
    if (state.kmlData && m.z) {
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, sz, sz); ctx.clip();
        ctx.translate(x, y); ctx.scale(sz / m.canvas.width, sz / m.canvas.height);
        drawKml(ctx, m.z, m.ox, m.oy, m.canvas.width, colors);
        ctx.restore();
    }
    ctx.lineWidth = Math.max(2, sz * 0.015);
    ctx.strokeStyle = col.fill;
    ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, sz - ctx.lineWidth, sz - ctx.lineWidth);
    ctx.restore();
    const hd = (showHeadingCheck.checked && exif.heading != null && !isNaN(exif.heading)) ? exif.heading : null;
    drawMapMarker(ctx, x + m.pts[0].x / m.canvas.width * sz, y + m.pts[0].y / m.canvas.height * sz, Math.max(4, sz * 0.045), col, null, hd);
}

/** Desenha a miniatura do mapa sobre a foto, com o círculo de localização no centro */
export function drawMapOverlay(ctx, w, h, exif, colors) {
    if (!mapEnabled() || !exif || exif.latitude == null || exif.longitude == null) return;
    const m = mapCanvasCache.get(mapKeyOf(exif));
    if (!m) return;
    const { pos, size } = mapSettings();
    const base = Math.min(w, h);
    const sz = Math.round(base * size), mg = Math.round(base * 0.02);
    const parts = pos.split('-');
    const x = parts[1] === 'left' ? mg : (parts[1] === 'right' ? w - sz - mg : Math.round((w - sz) / 2));
    const y = parts[0] === 'top' ? mg : h - sz - mg;
    drawMapPanel(ctx, x, y, sz, exif, colors, m);
}

/**
 * Quadro do mapa como imagem própria (quadrado de px × px), para ser posicionado pela página sobre a
 * área visível da foto. Devolve null se o mapa da foto ainda não estiver pronto.
 */
export function renderMapPanel(exif, colors, px = 512) {
    if (!mapEnabled() || !exif || exif.latitude == null || exif.longitude == null) return null;
    const m = mapCanvasCache.get(mapKeyOf(exif));
    if (!m) return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = px;
    drawMapPanel(cv.getContext('2d'), 0, 0, px, exif, colors, m);
    return cv;
}

function drawKml(ctx, z, ox, oy, W, colors) {
    const col = colors.marker, ov = colors.overlay;
    const lw = Math.max(2, W * 0.0035);
    const P = (c) => { const q = mapWorldPx(c[0], c[1], z); return [q.x - ox, q.y - oy]; };
    const trace = (arr) => arr.forEach((c, i) => { const q = P(c); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
    const alt = ov.line.toLowerCase() === col.stroke.toLowerCase() ? col.fill : col.stroke;   // cor de contraste (rótulos)
    const stroke2 = () => { ctx.lineWidth = lw; ctx.strokeStyle = ov.line; ctx.stroke(); };   // linha simples
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    state.kmlData.features.forEach(f => {
        if (f.kind === 'poly') {
            ctx.beginPath();
            f.rings.forEach(r => { trace(r); ctx.closePath(); });
            ctx.fillStyle = ov.fill;
            ctx.fill('evenodd');
            stroke2();
        } else if (f.kind === 'line') {
            ctx.beginPath(); trace(f.coords); stroke2();
        } else {
            const q = P(f.c), r = lw * 2.4;
            ctx.beginPath();
            ctx.moveTo(q[0], q[1] - r); ctx.lineTo(q[0] + r, q[1]); ctx.lineTo(q[0], q[1] + r); ctx.lineTo(q[0] - r, q[1]); ctx.closePath();
            ctx.fillStyle = ov.line; ctx.fill();
            ctx.lineWidth = lw * 0.7; ctx.strokeStyle = alt; ctx.stroke();
            if (f.name) {
                ctx.font = 'bold ' + Math.max(10, Math.round(W * 0.011)) + 'px sans-serif';
                ctx.textBaseline = 'middle';
                ctx.lineWidth = 3; ctx.strokeStyle = alt;
                ctx.strokeText(f.name, q[0] + r + 4, q[1]);
                ctx.fillStyle = ov.line; ctx.fillText(f.name, q[0] + r + 4, q[1]);
            }
        }
    });
    ctx.restore();
}

/** Desenha os retângulos de enquadramento dos mapas de seção, com o nome da seção */
function drawFrames(ctx, frames, z, ox, oy, W, colors) {
    const col = colors.marker, ov = colors.overlay;
    const lw = Math.max(2, W * 0.0035);
    const alt = ov.line.toLowerCase() === col.stroke.toLowerCase() ? col.fill : col.stroke;
    ctx.save();
    ctx.lineJoin = 'round';
    frames.forEach(f => {
        const a = mapWorldPx(f.nw[0], f.nw[1], z), b = mapWorldPx(f.se[0], f.se[1], z);
        const x = a.x - ox, y = a.y - oy, w = b.x - a.x, h = b.y - a.y;
        ctx.fillStyle = ov.fill;
        ctx.fillRect(x, y, w, h);
        ctx.lineWidth = lw; ctx.strokeStyle = ov.line; ctx.strokeRect(x, y, w, h);
        if (f.title) {
            ctx.font = 'bold ' + Math.max(12, Math.round(W * 0.016)) + 'px sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.lineWidth = 4; ctx.strokeStyle = alt;
            ctx.strokeText(f.title, x + lw * 3, y + lw * 3);
            ctx.fillStyle = ov.line;
            ctx.fillText(f.title, x + lw * 3, y + lw * 3);
        }
    });
    ctx.restore();
}

/** Mapa geral: todos os pontos enquadrados, cada um marcado por um círculo */
export async function overviewCanvas(points, W, H, zoom, labels, frames, heads, colors) {
    const m = await buildMapCanvas(points, W, H, zoom, true);
    const ctx = m.canvas.getContext('2d');
    if (state.kmlData && m.ok) drawKml(ctx, m.z, m.ox, m.oy, W, colors);
    if (frames) {
        if (m.ok) drawFrames(ctx, frames, m.z, m.ox, m.oy, W, colors);
    } else {
        const mr = labels ? Math.max(10, W * 0.013) : Math.max(4, W * 0.009);
        drawPointMarkers(ctx, m.pts, mr, colors, labels, heads);
    }
    return { canvas: m.canvas, ok: m.ok };
}

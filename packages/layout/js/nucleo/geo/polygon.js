/** Caixa envolvente e centro de caixa (coordenadas planas, UTM). Área, centróide e ponto na superfície: geo/geometria.js (JSTS). */

/** Caixa envolvente de pontos [x, y]; null se vazio */
export function bboxOf(pts) {
    if (!pts.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
    return { x0, y0, x1, y1 };
}

export const bboxCenter = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];

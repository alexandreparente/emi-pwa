/** Projeção inversa: pixel do mundo (zoom z) → [lat, lon] */
export function mapLatLon(x, y, z) {
    const sc = 256 * Math.pow(2, z);
    return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / sc))) * 180 / Math.PI, x / sc * 360 - 180];
}

export function mapWorldPx(lat, lon, z) {
    const sc = 256 * Math.pow(2, z);
    const sin = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180);
    return { x: (lon + 180) / 360 * sc, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * sc };
}

/** Área (canto NO e SE) exibida no mapa de uma seção, com o zoom de seção e o tamanho do quadro */
export function sectionFrame(exifs, W, H, zoom, fallbackBounds) {
    const pts = exifs.filter(x => x && x.latitude != null && x.longitude != null).map(x => [x.latitude, x.longitude]);
    const src = pts.length ? pts : (fallbackBounds || []);
    if (!src.length) return null;
    const la = src.map(q => q[0]), lo = src.map(q => q[1]);
    const a = mapWorldPx(Math.max(...la), Math.min(...lo), zoom), b = mapWorldPx(Math.min(...la), Math.max(...lo), zoom);
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    return { nw: mapLatLon(cx - W / 2, cy - H / 2, zoom), se: mapLatLon(cx + W / 2, cy + H / 2, zoom) };
}

/**
 * Posições dos símbolos das fotos em um mapa. Fotos muito próximas (círculos que se sobreporiam) formam
 * um grupo; os símbolos do grupo ocupam posições fixas em torno dele: a primeira no topo e as demais a
 * cada 45°, em sentido horário (anel interno a 4 raios; com mais de 8 fotos, anéis seguintes deslocados
 * 22,5°). Uma posição só é usada se estiver livre: sem colidir com outros símbolos, com pontos de outros
 * grupos nem com as bordas; caso contrário, passa-se à próxima posição.
 *
 * @param {{x:number,y:number}[]} pts  Pontos reais, em pixels do mapa
 * @param {number} r   Raio do símbolo
 * @param {number} W   Largura do mapa
 * @param {number} H   Altura do mapa
 * @returns {{i:number,x:number,y:number,moved:boolean}[]} Posição do símbolo de cada ponto (i = índice do ponto)
 */
export function layoutMarkers(pts, r, W, H) {
    const D = r * 2.1;
    const groups = [];
    pts.forEach((p, i) => {
        const g = groups.find(q => Math.hypot(q.x - p.x, q.y - p.y) <= D);
        if (g) g.idx.push(i); else groups.push({ x: p.x, y: p.y, idx: [i] });
    });
    const items = [], markers = [];
    groups.filter(g => g.idx.length === 1).forEach(g => {
        items.push({ i: g.idx[0], x: g.x, y: g.y, moved: false });
        markers.push({ x: g.x, y: g.y });
    });
    const free = (x, y, gi) => x >= r && x <= W - r && y >= r && y <= H - r
        && markers.every(m => Math.hypot(m.x - x, m.y - y) >= D)
        && groups.every((g, k) => k === gi || g.idx.length === 1 || g.idx.every(i => Math.hypot(pts[i].x - x, pts[i].y - y) >= r * 1.45));
    groups.forEach((g, gi) => {
        const n = g.idx.length;
        if (n === 1) return;
        let cx = 0, cy = 0;
        g.idx.forEach(i => { cx += pts[i].x; cy += pts[i].y; });
        cx /= n; cy /= n;
        const cand = (s) => {
            const ring = Math.floor(s / 8) + 1, k = s % 8;
            const R = r * (4 + (ring - 1) * 3.5);
            const a = (-90 + (ring % 2 ? 0 : 22.5) + 45 * k) * Math.PI / 180;
            return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
        };
        let slot = 0;
        g.idx.forEach(i => {
            let c = cand(slot), tries = 0;
            while (!free(c.x, c.y, gi) && tries < 64) { slot++; tries++; c = cand(slot); }
            if (tries >= 64) c = cand(slot - tries);   // sem posição livre: usa a posição padrão
            items.push({ i, x: c.x, y: c.y, moved: true });
            markers.push({ x: c.x, y: c.y });
            slot++;
        });
    });
    return items;
}

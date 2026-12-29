import { pontoNoAnel } from '#nucleo/geo/geometria.js';
import { gradeSvg, molduraSvg, larguraMoldura } from '../render/moldura.js';
import { esc } from '../util/texto.js';

/**
 * Malha municipal do IBGE, dividida por estado (itens/malha-ibge/, lida por report/malha-ibge.js): consulta do município/UF de um
 * ponto e mapa de localização. A leitura do TopoJSON é do topojson-client (vendor/). Malha = { ufs, municipios }, em que
 * `municipios` tem os das UFs necessárias, na ordem da malha inteira.
 * Coordenadas em graus (SIRGAS 2000 ≈ WGS84 na escala do mapa).
 */

/** Decodifica um objeto da topologia ('ufs' ou 'municipios'): feições { p: propriedades, polis: [[anel externo, furos…], …], bb: caixa } */
export function feicoes(topo, objeto, topojson = globalThis.topojson) {
    if (!topojson) throw new Error('topojson-client não carregado');
    return topojson.feature(topo, topo.objects[objeto]).features.map(f => {
        const polis = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        polis.forEach(p => p[0].forEach(([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }));
        return { p: f.properties || {}, polis, bb: [x0, y0, x1, y1] };
    });
}

const dentro = (polis, pt) => polis.some(p => pontoNoAnel(pt, p[0]) && !p.slice(1).some(h => pontoNoAnel(pt, h)));

/** UF que contém o ponto (undefined fora do Brasil) */
export const ufDoPonto = (ufs, lat, lon) => ufs.find(u => lon >= u.bb[0] && lon <= u.bb[2] && lat >= u.bb[1] && lat <= u.bb[3] && dentro(u.polis, [lon, lat]));

/** UFs com algum polígono cuja caixa toca a extensão [lon0, lat0, lon1, lat1]: por polígono, para uma ilha distante não contar como o estado inteiro */
export const ufsNaExtensao = (ufs, [lon0, lat0, lon1, lat1]) => ufs.filter(u => u.polis.some(([anel]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    anel.forEach(([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
    return x1 >= lon0 && x0 <= lon1 && y1 >= lat0 && y0 <= lat1;
}));

/** Distância (m) de um ponto à linha de contorno mais próxima (aproximação plana local) */
export function distanciaDivisa(polis, lat, lon) {
    const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110574;
    let min = Infinity;
    polis.forEach(p => p.forEach(anel => {
        for (let i = 1; i < anel.length; i++) {
            const ax = (anel[i - 1][0] - lon) * kx, ay = (anel[i - 1][1] - lat) * ky, bx = (anel[i][0] - lon) * kx, by = (anel[i][1] - lat) * ky;
            const dx = bx - ax, dy = by - ay, t = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0;
            min = Math.min(min, Math.hypot(ax + t * dx, ay + t * dy));
        }
    }));
    return min;
}

/** @returns {{codigo,municipio,uf,distDivisaM,feicao,feicaoUf, lat, lon}|null} */
export function localizar(malha, lat, lon) {
    const pt = [lon, lat];
    const f = malha.municipios.find(m => lon >= m.bb[0] && lon <= m.bb[2] && lat >= m.bb[1] && lat <= m.bb[3] && dentro(m.polis, pt));
    if (!f) return null;
    return {
        codigo: f.p.CD_MUN, municipio: f.p.NM_MUN, uf: f.p.SIGLA_UF, lat, lon,
        distDivisaM: distanciaDivisa(f.polis, lat, lon), feicao: f, feicaoUf: malha.ufs.find(u => u.p.SIGLA_UF === f.p.SIGLA_UF)
    };
}

/** Caminho SVG de polígonos projetados, descartando vértices a menos de `tol` do anterior */
function caminho(polis, X, Y, tol) {
    let d = '';
    polis.forEach(p => p.forEach(anel => {
        let ux = null, uy = null, n = 0;
        anel.forEach(([lon, lat], i) => {
            const x = X(lon), y = Y(lat);
            if (ux !== null && i < anel.length - 1 && Math.hypot(x - ux, y - uy) < tol) return;
            d += (n++ ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2); ux = x; uy = y;
        });
        if (n) d += 'Z';
    }));
    return d;
}

const PASSOS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];

/** Rótulo curto de graticula: omite minutos/segundos zerados (38°W, 38°25'W, 38°25'30"W) */
export function rotuloGrau(v, eixo) {
    const hemi = eixo === 'lat' ? (v < 0 ? 'S' : 'N') : (v < 0 ? 'W' : 'E');
    const t = Math.round(Math.abs(v) * 3600), g = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sg = t % 60;
    return g + '°' + (m || sg ? String(m).padStart(2, '0') + "'" : '') + (sg ? String(sg).padStart(2, '0') + '"' : '') + hemi;
}

/**
 * Valores da graticule entre a e b: passo "redondo" com até `alvo` divisões; se menos de `minimo` marcas caírem na parte
 * visível (sem as bordas, `borda` = fração do intervalo), o passo diminui até haver `minimo` (pelo menos 2 por face).
 */
const ticks = (a, b, alvo, borda = 0, minimo = 2) => {
    const lista = (passo) => { const out = []; for (let v = Math.ceil(a / passo) * passo; v <= b + 1e-9; v += passo) out.push(Math.round(v / passo) * passo); return out; };
    const visiveis = (l) => l.filter(v => v > a + borda * (b - a) && v < b - borda * (b - a)).length;
    let i = PASSOS.findIndex(p => (b - a) / p <= alvo); if (i < 0) i = PASSOS.length - 1;
    while (i > 0 && visiveis(lista(PASSOS[i])) < minimo) i--;
    return lista(PASSOS[i]);
};

let seq = 0;

/** Margem da moldura dentro do quadro (mm): a externa (faixa ou tiques) e os rótulos ficam nela; a de tiques internos usa o próprio quadro */
const GAP = 0.8, ROT_H = 1.5;
const margem = (estilo) => estilo.moldura ? larguraMoldura(estilo.moldura) + GAP + ROT_H : 0;

/** Caixa do 2º quadro: o município e as áreas destacadas */
function caixaMunicipio(feicao, areas) {
    const pts = areas.flat(), bb = feicao.bb;
    return pts.length ? [Math.min(bb[0], ...pts.map(p => p[0])), Math.min(bb[1], ...pts.map(p => p[1])), Math.max(bb[2], ...pts.map(p => p[0])), Math.max(bb[3], ...pts.map(p => p[1]))] : bb.slice();
}
const FOLGA_MUNICIPIO = 0.15;

/** Extensão [lon0, lat0, lon1, lat1] que o quadro 'municipio' de `larg` × `alt` mm mostra: diz de que UFs vêm os municípios vizinhos */
export function extensaoMunicipio(loc, areas, larg, alt = 0, estilo = {}) {
    const m = 2 * margem(estilo), q = enquadrar(caixaMunicipio(loc.feicao, areas), 0, 0, larg - m, (alt > 0 ? alt : larg) - m, FOLGA_MUNICIPIO);
    return [q.lon0, q.lat0, q.lon1, q.lat1];
}

/**
 * Quadro de localização: `bb` (graus) ajustado à proporção do quadro (largura fw × altura fh, em unidades
 * do SVG) com a folga `folga` (fração). Devolve as funções de projeção e a extensão geográfica visível.
 */
function enquadrar(bb, fx, fy, fw, fh, folga) {
    const k = Math.cos(((bb[1] + bb[3]) / 2) * Math.PI / 180);
    let w = (bb[2] - bb[0]) * (1 + 2 * folga) * k, h = (bb[3] - bb[1]) * (1 + 2 * folga);
    const asp = fw / fh;
    if (w / h < asp) w = h * asp; else h = w / asp;
    const s = fw / w, cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
    const X = (lon) => fx + fw / 2 + (lon - cx) * k * s, Y = (lat) => fy + fh / 2 - (lat - cy) * s;
    return { X, Y, s, lon0: cx - w / k / 2, lon1: cx + w / k / 2, lat0: cy - h / 2, lat1: cy + h / 2 };
}

/**
 * Mapa de localização em SVG, em milímetros (viewBox = tamanho real), dois quadros QUADRADOS de lado fixo,
 * um abaixo do outro (`vertical`, lado = largura do bloco) ou lado a lado (`horizontal`), separados por `espaco` mm, ocupando toda a largura `larg`:
 *  1º — a UF enquadrada inteira, UFs vizinhas em cinza claro e o município destacado;
 *  2º — o município enquadrado, municípios vizinhos em cinza claro e a(s) área(s) destacada(s).
 * Os rótulos da graticule ficam dentro do quadro, para o espaçamento entre os quadros ser só o `espaco`.
 * @param {number} larg largura disponível (mm)
 * @param {number} [alt] altura (mm) do quadro único ('estado' ou 'municipio'): ele pode ser um retângulo e o mapa se ajusta a ele; sem `alt`, é quadrado
 * @param {number[][][]} [areas] anéis [lon, lat] das áreas do layout
 * @param {{grade?:string, moldura?:string}} [estilo] decoração (render/moldura.js); vazio = desenho simples: sem grade e com tiques internos
 */
export function localizacaoSvg(malha, loc, areas = [], larg = 60, espaco = 2, disposicao = 'vertical', alt = 0, estilo = {}) {
    // 'estado' ou 'municipio': um só quadrado (bloco de localização independente); senão os dois, em coluna ou lado a lado
    const solo = disposicao === 'estado' || disposicao === 'municipio', vertical = disposicao !== 'horizontal';
    const L = solo || vertical ? larg : (larg - espaco) / 2, id = 'lc' + (++seq), f = (v) => v.toFixed(2);
    const LW = L, LH = solo && alt > 0 ? alt : L;   // largura e altura de cada quadro
    // a graticule acompanha o tamanho do quadro: fontes, marcas e margens crescem com o lado; quadros maiores têm mais divisões
    // tamanhos fixos (margens, marcas e fontes): iguais em todos os quadros; as fontes vêm do tema (--rp-loc-coord-size e --rp-loc-nome-size)
    const u = 1, alvoX = Math.max(2, Math.min(5, Math.round(LW / 25))), alvoY = Math.max(2, Math.min(5, Math.round(LH / 25)));
    const quadroSvg = (n, x0, y0, bb, folga, desenho) => {
        const molduraTipo = estilo.moldura || 'tiques-internos', deco = !!estilo.moldura, larg = deco ? larguraMoldura(estilo.moldura) : 0, gap = GAP, rotH = ROT_H, mgn = margem(estilo), qx = x0 + mgn, qy = y0 + mgn, qw = LW - 2 * mgn, qh = LH - 2 * mgn;
        const q = enquadrar(bb, qx, qy, qw, qh, folga), tol = 0.12;
        const xs = ticks(q.lon0, q.lon1, alvoX, 5 * u / qw).filter(v => { const x = q.X(v); return x > qx + 5 * u && x < qx + qw - 5 * u; });
        const ys = ticks(q.lat0, q.lat1, alvoY, 5 * u / qh).filter(v => { const y = q.Y(v); return y > qy + 5 * u && y < qy + qh - 5 * u; });
        const px = xs.map(v => q.X(v)), py = ys.map(v => q.Y(v));
        let o = `<clipPath id="${id}${n}"><rect x="${f(qx)}" y="${f(qy)}" width="${f(qw)}" height="${f(qh)}"/></clipPath><g clip-path="url(#${id}${n})"><rect class="lc-mar" x="${f(qx)}" y="${f(qy)}" width="${f(qw)}" height="${f(qh)}"/>${desenho(q, tol)}${estilo.grade ? gradeSvg(estilo.grade, 'lc', qx, qy, qw, qh, px, py) : ''}</g>`;
        // com decoração, as coordenadas ficam fora da moldura (em cima/embaixo e nos dois lados); sem ela, dentro do quadro
        xs.forEach((v, i) => {
            const t = rotuloGrau(v, 'lon');
            if (!deco) o += `<text class="lc-gr" x="${f(px[i])}" y="${f(qy + 2.6 * u)}" text-anchor="middle">${t}</text>`;
            else o += `<text class="lc-gr" x="${f(px[i])}" y="${f(qy - larg - gap)}" text-anchor="middle">${t}</text><text class="lc-gr" x="${f(px[i])}" y="${f(qy + qh + larg + gap + rotH * 0.9)}" text-anchor="middle">${t}</text>`;
        });
        ys.forEach((v, i) => {
            const t = rotuloGrau(v, 'lat');
            if (!deco) o += `<text class="lc-gr" transform="translate(${f(qx + 2.6 * u)} ${f(py[i])}) rotate(-90)" text-anchor="middle">${t}</text>`;
            else o += `<text class="lc-gr" transform="translate(${f(qx - larg - gap)} ${f(py[i])}) rotate(-90)" text-anchor="middle">${t}</text><text class="lc-gr" transform="translate(${f(qx + qw + larg + gap + rotH * 0.9)} ${f(py[i])}) rotate(-90)" text-anchor="middle">${t}</text>`;
        });
        return o + `<rect class="lc-fr" x="${f(qx)}" y="${f(qy)}" width="${f(qw)}" height="${f(qh)}"/>` + molduraSvg(molduraTipo, 'lc', qx, qy, qw, qh, px, py);
    };
    const sobre = (feicao, q) => feicao.bb[2] >= q.lon0 && feicao.bb[0] <= q.lon1 && feicao.bb[3] >= q.lat0 && feicao.bb[1] <= q.lat1;
    const nomeEm = (ft, q, cls, txt) => { const cx = (ft.bb[0] + ft.bb[2]) / 2, cy = (ft.bb[1] + ft.bb[3]) / 2; return cx > q.lon0 && cx < q.lon1 && cy > q.lat0 && cy < q.lat1 ? `<text class="${cls}" x="${f(q.X(cx))}" y="${f(q.Y(cy))}" text-anchor="middle">${esc(txt)}</text>` : ''; };

    const A = disposicao === 'municipio' ? '' : quadroSvg('A', 0, 0, loc.feicaoUf.bb, 0.1, (q, tol) => {
        let o = '';
        malha.ufs.filter(u => u !== loc.feicaoUf && sobre(u, q)).forEach(u => { o += `<path class="lc-viz" d="${caminho(u.polis, q.X, q.Y, tol)}"/>` + nomeEm(u, q, 'lc-sig', u.p.SIGLA_UF); });
        o += `<path class="lc-uf" d="${caminho(loc.feicaoUf.polis, q.X, q.Y, tol)}"/>`;
        o += `<path class="lc-mun" d="${caminho(loc.feicao.polis, q.X, q.Y, tol / 2)}"/>`;
        return o + nomeEm(loc.feicaoUf, q, 'lc-nome', loc.uf);
    });

    const pts = areas.flat();
    const B = disposicao === 'estado' ? '' : quadroSvg('B', solo ? 0 : vertical ? 0 : L + espaco, solo ? 0 : vertical ? L + espaco : 0, caixaMunicipio(loc.feicao, areas), FOLGA_MUNICIPIO, (q, tol) => {
        let o = '';
        const viz = malha.municipios.filter(m => m !== loc.feicao && sobre(m, q)).slice(0, 80);
        viz.forEach(m => { o += `<path class="lc-viz" d="${caminho(m.polis, q.X, q.Y, tol)}"/>`; });
        o += `<path class="lc-uf" d="${caminho(loc.feicao.polis, q.X, q.Y, tol / 2)}"/>`;
        const col = []; viz.forEach(m => { const t = nomeEm(m, q, 'lc-vn', m.p.NM_MUN); if (t) col.push(t); });
        o += col.slice(0, 5).join('');
        const dA = areas.map(r => `M${r.map(([lon, lat]) => f(q.X(lon)) + ' ' + f(q.Y(lat))).join('L')}Z`).join('');
        if (dA) o += `<path class="${estilo.exibir === 'quadro' ? 'lc-quadro' : 'lc-area'}" d="${dA}"/>`;
        // anel de destaque: diâmetro = 10% do menor lado do quadro; só aparece se o desenho da área (ou do quadro) for menor que metade dele (evita um anel de 6 mm em torno de uma área de 5,9 mm)
        const diam = 0.1 * Math.min(LW, LH);
        const w = pts.length ? (Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0]))) * Math.cos(loc.lat * Math.PI / 180) * q.s : 0;
        if (w < diam / 2) o += `<circle class="lc-anel" cx="${f(q.X(loc.lon))}" cy="${f(q.Y(loc.lat))}" r="${f(diam / 2)}"/>`;
        return o + nomeEm(loc.feicao, q, 'lc-nome', loc.municipio);
    });
    return `<svg class="lc" xmlns="http://www.w3.org/2000/svg" width="${f(solo ? LW : larg)}mm" height="${f(!solo && vertical ? 2 * L + espaco : LH)}mm" viewBox="0 0 ${f(solo ? LW : larg)} ${f(!solo && vertical ? 2 * L + espaco : LH)}">${A}${B}</svg>`;
}

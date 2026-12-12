/**
 * Geometria dos polígonos, feita com o JSTS (vendor/jsts: porte do JTS/GEOS, os mesmos algoritmos de QGIS e GDAL) sobre
 * coordenadas em Albers de área igual (parâmetros do Brasil/IBGE; projeção do proj4, vendor/proj4). Por ser de área
 * igual, a área plana em Albers é a área no elipsoide. Bibliotecas lidas de `globalThis` (jsts, proj4).
 *
 * Feição de polígono = { kind: 'poly', rings: [[lat, lon][], …] } (anel externo e furos); as funções recebem a lista de feições
 * da camada (qualquer tipo; só as de polígono contam) e guardam o resultado em cache por essa lista. Regras:
 *  - a área total é a SOMA das áreas das feições (sobreposição contada mais de uma vez; não há dissolução nem verificação
 *    espacial entre feições: união e interseção custam caro em camadas grandes e não são do escopo da extensão);
 *  - o "centróide" do layout é o PONTO NA SUPERFÍCIE (garantidamente dentro de alguma feição) do conjunto das feições.
 */

/** Albers do Brasil (IBGE), elipsoide GRS80 */
export const ALBERS_DEF = '+proj=aea +lat_1=-2 +lat_2=-22 +lat_0=-12 +lon_0=-54 +x_0=5000000 +y_0=10000000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';   // SIRGAS 2000 / Brasil Albers (EPSG:10857)
function libs() {
    const { jsts, proj4 } = globalThis;
    if (!jsts || !proj4) throw new Error('Bibliotecas jsts/proj4 não carregadas');
    return { jsts, proj4 };
}

let conv = null;
const conversor = () => conv || (conv = libs().proj4('EPSG:4326', ALBERS_DEF));

/** [lat, lon] → [x, y] em Albers (m) */
export const paraAlbers = ([lat, lon]) => conversor().forward([lon, lat]);
/** [x, y] em Albers (m) → [lat, lon] */
export const deAlbers = ([x, y]) => { const [lon, lat] = conversor().inverse([x, y]); return [lat, lon]; };

/** Anel [lat, lon][] → pontos Albers [x, y][] fechados (primeiro = último) */
function anelAlbers(anel) {
    const p = anel.map(paraAlbers);
    if (p.length && (p[0][0] !== p[p.length - 1][0] || p[0][1] !== p[p.length - 1][1])) p.push(p[0]);
    return p;
}

/** Polígono do JSTS (Albers) de uma feição, ou null se o anel externo é degenerado (menos de 3 pontos distintos) */
function poligonoJsts(feicao) {
    const { jsts } = libs();
    const g = new jsts.geom.GeometryFactory(), C = ([x, y]) => new jsts.geom.Coordinate(x, y);
    const aneis = (feicao.rings || []).map(anelAlbers).filter(a => a.length >= 4);
    if (!aneis.length) return null;
    return g.createPolygon(g.createLinearRing(aneis[0].map(C)), aneis.slice(1).map(a => g.createLinearRing(a.map(C))));
}

const cache = new WeakMap();

/**
 * Área, ponto na superfície e centroide dos polígonos de uma lista de feições (em cache pela própria lista, que não muda
 * depois de lida). O ponto na superfície (getInteriorPoint) fica sempre dentro do polígono; o centroide (getCentroid, o centro
 * de massa da área em Albers) pode cair fora, num polígono côncavo ou com furo.
 * @param {{kind:string, rings?:number[][][]}[]} todas feições da camada
 * @returns {{areaM2:number, pontoSuperficie:number[]|null, centroide:number[]|null}} pontos: [lat, lon]
 */
export function analisarPoligonos(todas) {
    if (cache.has(todas)) return cache.get(todas);
    const { jsts } = libs();
    const polis = todas.filter(f => f.kind === 'poly').map(poligonoJsts).filter(Boolean);
    const areaM2 = polis.reduce((s, p) => s + p.getArea(), 0);
    let pontoSuperficie = null, centroide = null;
    try {
        const alvo = new jsts.geom.GeometryFactory().createMultiPolygon(polis);
        const c = alvo.isEmpty() ? null : alvo.getInteriorPoint().getCoordinate();
        pontoSuperficie = c ? deAlbers([c.x, c.y]) : null;
        const m = alvo.isEmpty() ? null : alvo.getCentroid().getCoordinate();
        centroide = m ? deAlbers([m.x, m.y]) : null;
    } catch { pontoSuperficie = null; centroide = null; }
    const r = { areaM2, pontoSuperficie, centroide };
    cache.set(todas, r);
    return r;
}

/** Área (m²) dos polígonos da camada: a soma das áreas de cada feição (sem dissolver) */
export const areaM2 = (feicoes) => analisarPoligonos(feicoes).areaM2;

/** Ponto na superfície [lat, lon] dos polígonos da camada, ou null */
export const pontoSuperficie = (feicoes) => analisarPoligonos(feicoes).pontoSuperficie;

/** O ponto [x, y] está dentro do anel [x, y][]? (JSTS: contagem de cruzamentos de raio; sobre a borda conta como dentro) */
export function pontoNoAnel(pt, anel) {
    const { jsts } = libs();
    return jsts.algorithm.PointLocation.isInRing(new jsts.geom.Coordinate(pt[0], pt[1]), anel.map(([x, y]) => new jsts.geom.Coordinate(x, y)));
}

/** Motivos (JTS TopologyValidationError.getErrorType) em português */
const MOTIVOS = { 2: 'um furo fica fora do contorno externo', 3: 'furos aninhados', 4: 'o interior do polígono fica desconexo', 5: 'o contorno cruza a si mesmo', 6: 'o contorno cruza a si mesmo', 7: 'contornos externos aninhados', 8: 'contornos duplicados', 9: 'poucos pontos distintos', 10: 'coordenada inválida', 11: 'contorno não fechado' };

const ROTULO_TIPO = { poly: 'polígono', line: 'linha', point: 'ponto' };
const coordOk = ([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

/**
 * Valida as feições de uma camada (polígonos, linhas e pontos): coordenadas dentro dos limites geográficos e, no JSTS
 * (IsValidOp: o mesmo teste do GEOS, de QGIS e GDAL), a geometria de cada polígono e de cada linha. Para ponto o teste do
 * JSTS é só "coordenada válida", feito direto na lista para não criar um objeto por ponto em camadas grandes. Devolve só o
 * primeiro problema de cada feição inválida; lista vazia = camada válida.
 * @param {{kind:string, rings?:number[][][], coords?:number[][], c?:number[]}[]} todas feições da camada
 * @returns {{tipo:string, feicao:number, motivo:string, lat:number|null, lon:number|null}[]}
 *   tipo: 'polígono' | 'linha' | 'ponto'; feicao: posição (1-based) entre as feições do mesmo tipo
 */
export function validarFeicoes(todas) {
    const { jsts } = libs(), out = [], n = { poly: 0, line: 0, point: 0 };
    const falha = (f, motivo, lat = null, lon = null) => out.push({ tipo: ROTULO_TIPO[f.kind], feicao: n[f.kind], motivo, lat, lon });
    todas.forEach(f => {
        if (!(f.kind in n)) return;
        n[f.kind]++;
        const pts = f.kind === 'poly' ? (f.rings || []).flat() : f.kind === 'line' ? (f.coords || []) : [f.c];
        const ruim = pts.find(q => !q || !coordOk(q));
        if (ruim !== undefined || !pts.length) { falha(f, 'coordenada inválida ou fora dos limites geográficos', ruim && Number.isFinite(ruim[0]) ? ruim[0] : null, ruim && Number.isFinite(ruim[1]) ? ruim[1] : null); return; }
        if (f.kind === 'point') return;
        let g = null;
        try {
            if (f.kind === 'poly') g = poligonoJsts(f);
            else { const fab = new jsts.geom.GeometryFactory(); g = fab.createLineString(f.coords.map(q => { const [x, y] = paraAlbers(q); return new jsts.geom.Coordinate(x, y); })); }
        } catch { g = null; }
        if (!g) { falha(f, f.kind === 'poly' ? 'contorno com poucos pontos' : 'linha com menos de 2 pontos'); return; }
        const erro = new jsts.operation.valid.IsValidOp(g).getValidationError();
        if (!erro) return;
        const c = erro.getCoordinate(), ll = c && isFinite(c.x) && isFinite(c.y) ? deAlbers([c.x, c.y]) : [null, null];
        falha(f, MOTIVOS[erro.getErrorType()] || erro.getMessage(), ll[0], ll[1]);
    });
    return out;
}

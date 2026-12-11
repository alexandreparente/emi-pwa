import { defBuffer } from '../geo/medicao.js';

/**
 * Buffer em metros de uma geometria (ponto, linha ou polígono, simples ou múltiplos), pelo JSTS (Geometry.buffer).
 * O JSTS mede no plano: a geometria vai para a projeção escolhida em Configurações > Medições (geo/medicao.js, defBuffer)
 * e o resultado volta a [lon, lat]. Padrão: azimutal equidistante (proj4, +proj=aeqd no GRS80) centrada no meio da
 * feição, onde as distâncias a partir do centro são exatas e, no tamanho de uma feição de campo, a deformação é
 * desprezível (fator de escala ≈ 1 + d²/6R²: 1,00001 a 50 km do centro). A UTM do fuso erra até ~0,04% (fator 0,9996
 * no meridiano central). Bibliotecas de globalThis (vendor/jsts, vendor/proj4). Função pura.
 *
 *   bufferMetros(geometria GeoJSON, distância em metros, escolha = { projecao, def }) → GeoJSON Polygon ou MultiPolygon
 * Lança Error (mensagem para o usuário) com distância fora de (0, DISTANCIA_MAX] ou geometria sem resultado.
 */
export const DISTANCIA_MAX = 100000;
/** Segmentos por quarto de círculo nos cantos arredondados (o padrão do JSTS é 8) */
const SEGMENTOS = 16;
/** Casas decimais das coordenadas devolvidas (1e-9° ≈ 0,1 mm; a mesma precisão do desenho) */
const arred = (v) => Math.round(v * 1e9) / 1e9;

function libs() {
    const { jsts, proj4 } = globalThis;
    if (!jsts || !proj4) throw new Error('Bibliotecas jsts/proj4 não carregadas');
    return { jsts, proj4 };
}

/** Aplica fn a cada posição [x, y] de coordenadas GeoJSON de qualquer profundidade */
const mapear = (c, fn) => (typeof c[0] === 'number' ? fn(c) : c.map(x => mapear(x, fn)));

/** Meio do retângulo envolvente das posições [lon, lat] */
function centro(coords) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    mapear(coords, ([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    return [(x0 + x1) / 2, (y0 + y1) / 2];
}

export function bufferMetros(geometria, distancia, escolha) {
    const d = Number(distancia);
    if (!Number.isFinite(d) || d <= 0) throw new Error('Informe uma distância maior que zero, em metros.');
    if (d > DISTANCIA_MAX) throw new Error(`A distância máxima é de ${DISTANCIA_MAX / 1000} km.`);
    if (!geometria || !geometria.coordinates) throw new Error('Feição sem geometria.');
    const { jsts, proj4 } = libs();
    const [lon0, lat0] = centro(geometria.coordinates);
    const proj = proj4('EPSG:4326', defBuffer(escolha, [lat0, lon0]));
    const plana = { type: geometria.type, coordinates: mapear(geometria.coordinates, (p) => proj.forward([p[0], p[1]])) };
    const g = new jsts.io.GeoJSONReader().read(plana).buffer(d, SEGMENTOS);
    if (g.isEmpty()) throw new Error('O buffer não gerou área.');
    const r = new jsts.io.GeoJSONWriter().write(g);
    if (r.type !== 'Polygon' && r.type !== 'MultiPolygon') throw new Error('O buffer não gerou um polígono.');
    return { type: r.type, coordinates: mapear(r.coordinates, (p) => proj.inverse(p).map(arred)) };
}

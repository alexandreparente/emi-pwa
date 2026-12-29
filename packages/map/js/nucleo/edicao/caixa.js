import { defBuffer } from '#nucleo/geo/medicao.js';
import { arred, centro, libs, mapear } from './buffer.js';

/**
 * Caixa delimitadora (envelope) de uma geometria GeoJSON, pelo JSTS (Geometry.getEnvelope), em [lon, lat]: o retângulo
 * de lados norte-sul e leste-oeste que contém a feição (como "Caixas delimitadoras" do QGIS, no sistema da camada,
 * WGS 84). Biblioteca de globalThis (vendor/jsts). Função pura.
 *   caixaDelimitadora(geometria) → GeoJSON Polygon, ou null quando o envelope não tem área (ponto; linha só norte-sul ou
 *     só leste-oeste)
 */
export function caixaDelimitadora(geometria) {
    const { jsts } = globalThis;
    if (!jsts) throw new Error('Biblioteca jsts não carregada');
    const e = new jsts.io.GeoJSONReader().read(geometria).getEnvelope();
    if (e.getGeometryType() !== 'Polygon' || !(e.getArea() > 0)) return null;
    return new jsts.io.GeoJSONWriter().write(e);
}

/** Largura mínima (m) da caixa orientada: abaixo dela, a linha é reta (só a projeção a curva) */
const LARGURA_MIN = 0.001;

/**
 * Caixa delimitadora orientada: o retângulo de menor área, em qualquer direção, que contém a feição (como a "Caixa
 * delimitadora mínima orientada" do QGIS). O de menor área tem um lado sobre uma aresta do fecho convexo: pelo JSTS, gira-se o
 * fecho (Geometry.convexHull) por cada aresta (AffineTransformation) e fica o menor envelope, girado de volta. (O
 * MinimumDiameter do JSTS dá o retângulo de menor largura, que nem sempre é o de menor área.) Em metros, na projeção
 * azimutal equidistante centrada na feição, para os cantos serem retos no terreno. Função pura.
 *   caixaOrientada(geometria) → GeoJSON Polygon, ou null sem área (ponto, linha reta)
 */
export function caixaOrientada(geometria) {
    const { jsts, proj4 } = libs(), { AffineTransformation } = jsts.geom.util;
    const [lon, lat] = centro(geometria.coordinates), proj = proj4('EPSG:4326', defBuffer(null, [lat, lon]));
    const plana = { type: geometria.type, coordinates: mapear(geometria.coordinates, (p) => proj.forward([p[0], p[1]])) };
    const fecho = new jsts.io.GeoJSONReader().read(plana).convexHull();
    if (fecho.getGeometryType() !== 'Polygon') return null;
    const v = fecho.getCoordinates();
    let menor = null;
    for (let i = 1; i < v.length; i++) {
        const angulo = Math.atan2(v[i].y - v[i - 1].y, v[i].x - v[i - 1].x);
        const caixa = AffineTransformation.rotationInstance(-angulo).transform(fecho).getEnvelopeInternal();
        if (!menor || caixa.getArea() < menor.caixa.getArea()) menor = { angulo, caixa };
    }
    if (Math.min(menor.caixa.getWidth(), menor.caixa.getHeight()) < LARGURA_MIN) return null;
    const g = AffineTransformation.rotationInstance(menor.angulo).transform(fecho.getFactory().toGeometry(menor.caixa));
    return { type: 'Polygon', coordinates: mapear(new jsts.io.GeoJSONWriter().write(g).coordinates, (p) => proj.inverse(p).map(arred)) };
}

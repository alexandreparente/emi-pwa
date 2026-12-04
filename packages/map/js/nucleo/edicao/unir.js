import { jsts, paraGeoJson, poligono } from './jsts.js';

/**
 * Une polígonos vizinhos (JSTS, em Albers) num polígono só. Antes da união, cada um é encaixado nos vértices dos outros a até
 * ENCAIXE metros (GeometrySnapper), o que fecha frestas de desenho à mão; depois, os vértices alinhados que sobram da antiga
 * divisa (a menos de 1 mm da reta) saem (Douglas-Peucker).
 * Recebe: lista de GeoJSON Polygon (2 ou mais). Devolve: um GeoJSON Polygon.
 * Lança Error (mensagem para o usuário) se os polígonos não se tocam (a união daria mais de uma parte).
 */
const ENCAIXE = 0.05;

export function unirPoligonos(geoms) {
    const J = jsts();
    if (geoms.length < 2) throw new Error('Escolha dois polígonos para unir.');
    let u = poligono(geoms[0]);
    for (const g of geoms.slice(1)) {
        const [a, b] = J.operation.overlay.snap.GeometrySnapper.snap(u, poligono(g), ENCAIXE);
        u = a.union(b);
    }
    u = J.simplify.DouglasPeuckerSimplifier.simplify(u, 0.001);
    if (u.getGeometryType() !== 'Polygon') throw new Error('Os polígonos não se tocam: a união daria partes separadas.');
    return paraGeoJson(u);
}

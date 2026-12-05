import { jsts, linha, linhaParaGeoJson, paraGeoJson, poligono } from './jsts.js';

/**
 * Unir feições (JSTS, em Albers), vizinhas ou separadas.
 *  - unirPoligonos(geoms): Polygon e MultiPolygon. Antes da união, cada um é encaixado nos vértices dos outros a até
 *    ENCAIXE metros (GeometrySnapper), o que fecha frestas de desenho à mão; depois, os vértices alinhados que sobram da
 *    antiga divisa (a menos de 1 mm da reta) saem (Douglas-Peucker). Vizinhos viram um Polygon; separados, um MultiPolygon.
 *  - unirLinhas(geoms): LineString e MultiLineString. As linhas que se encontram pelas pontas viram uma só (LineMerger);
 *    as que não se encontram ficam como partes de uma MultiLineString.
 * Recebe: lista de geometrias GeoJSON (2 ou mais). Devolve: uma geometria GeoJSON (simples, se o resultado tem uma parte).
 * Lança Error (mensagem para o usuário) com menos de duas geometrias.
 */
const ENCAIXE = 0.05;

export function unirPoligonos(geoms) {
    const J = jsts();
    if (geoms.length < 2) throw new Error('Escolha duas feições para unir.');
    let u = poligono(geoms[0]);
    for (const g of geoms.slice(1)) {
        const [a, b] = J.operation.overlay.snap.GeometrySnapper.snap(u, poligono(g), ENCAIXE);
        u = a.union(b);
    }
    u = J.simplify.DouglasPeuckerSimplifier.simplify(u, 0.001);
    if (u.isEmpty()) throw new Error('A união ficou vazia.');
    return paraGeoJson(u);
}

export function unirLinhas(geoms) {
    const J = jsts();
    if (geoms.length < 2) throw new Error('Escolha duas feições para unir.');
    const m = new J.operation.linemerge.LineMerger();
    geoms.forEach(g => m.add(linha(g)));
    const partes = m.getMergedLineStrings().toArray();
    const f = new J.geom.GeometryFactory();
    return linhaParaGeoJson(f.createMultiLineString(partes));
}

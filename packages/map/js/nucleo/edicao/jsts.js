import { deAlbers, paraAlbers } from '../geo/geometria.js';

/**
 * Ponte entre geometrias GeoJSON ([lon, lat]) e o JSTS em Albers (metros), para as operações de edição (dividir, unir).
 * As bibliotecas vêm de `globalThis` (vendor/jsts, vendor/proj4), como em geo/geometria.js.
 */
export function jsts() {
    if (!globalThis.jsts) throw new Error('Biblioteca jsts não carregada');
    return globalThis.jsts;
}

const fabrica = () => new (jsts().geom.GeometryFactory)();
const coord = ([lon, lat]) => { const [x, y] = paraAlbers([lat, lon]); return new (jsts().geom.Coordinate)(x, y); };
/** Casas decimais das coordenadas devolvidas (1e-9° ≈ 0,1 mm; a mesma precisão do desenho) */
const arred = (v) => Math.round(v * 1e9) / 1e9;
const lonLat = (c) => { const [lat, lon] = deAlbers([c.x, c.y]); return [arred(lon), arred(lat)]; };

function anel(coords) {
    const a = coords.map(coord);
    if (!a[0].equals2D(a[a.length - 1])) a.push(a[0].copy());
    return fabrica().createLinearRing(a);
}

/** GeoJSON Polygon → polígono JSTS (Albers) */
export function poligono(geom) {
    const [ext, ...furos] = geom.coordinates;
    return fabrica().createPolygon(anel(ext), furos.map(anel));
}

/** GeoJSON LineString → linha JSTS (Albers) */
export const linha = (geom) => fabrica().createLineString(geom.coordinates.map(coord));

/** Polígono JSTS (Albers) → GeoJSON Polygon */
export function paraGeoJson(p) {
    const aneis = [p.getExteriorRing()];
    for (let i = 0; i < p.getNumInteriorRing(); i++) aneis.push(p.getInteriorRingN(i));
    return { type: 'Polygon', coordinates: aneis.map(r => r.getCoordinates().map(lonLat)) };
}

/** O ponto [lon, lat] está dentro do GeoJSON Polygon (ou na borda)? */
export function contemPonto(geom, [lon, lat]) {
    const p = poligono(geom);
    return p.intersects(fabrica().createPoint(coord([lon, lat])));
}

import { deAlbers, paraAlbers } from '#nucleo/geo/geometria.js';

/**
 * Ponte entre geometrias GeoJSON ([lon, lat]) e o JSTS em Albers (metros), para as operações de edição (dividir, unir,
 * validar): Polygon e MultiPolygon, LineString e MultiLineString. As bibliotecas vêm de `globalThis` (vendor/jsts,
 * vendor/proj4), como em geo/geometria.js.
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

const umPoligono = ([ext, ...furos]) => fabrica().createPolygon(anel(ext), furos.map(anel));

/** GeoJSON Polygon ou MultiPolygon → polígono (ou multipolígono) JSTS (Albers) */
export function poligono(geom) {
    if (geom.type === 'MultiPolygon') return fabrica().createMultiPolygon(geom.coordinates.map(umPoligono));
    return umPoligono(geom.coordinates);
}

/** GeoJSON LineString ou MultiLineString → linha (ou multilinha) JSTS (Albers) */
export function linha(geom) {
    if (geom.type === 'MultiLineString') return fabrica().createMultiLineString(geom.coordinates.map(l => fabrica().createLineString(l.map(coord))));
    return fabrica().createLineString(geom.coordinates.map(coord));
}

/** Geometria JSTS (Albers) → as partes simples, cada uma um JSTS Polygon, LineString ou Point */
const partesJsts = (g) => Array.from({ length: g.getNumGeometries() }, (_, i) => g.getGeometryN(i)).filter(p => !p.isEmpty());

function aneisDe(p) {
    const aneis = [p.getExteriorRing()];
    for (let i = 0; i < p.getNumInteriorRing(); i++) aneis.push(p.getInteriorRingN(i));
    return aneis.map(r => r.getCoordinates().map(lonLat));
}

/** Polígono ou multipolígono JSTS (Albers) → GeoJSON Polygon (uma parte) ou MultiPolygon (duas ou mais) */
export function paraGeoJson(g) {
    const partes = partesJsts(g).filter(p => p.getGeometryType() === 'Polygon');
    if (partes.length === 1) return { type: 'Polygon', coordinates: aneisDe(partes[0]) };
    return { type: 'MultiPolygon', coordinates: partes.map(aneisDe) };
}

/** Linha ou multilinha JSTS (Albers) → GeoJSON LineString (uma parte) ou MultiLineString (duas ou mais) */
export function linhaParaGeoJson(g) {
    const partes = partesJsts(g).filter(p => p.getGeometryType() === 'LineString');
    const coords = (l) => l.getCoordinates().map(lonLat);
    if (partes.length === 1) return { type: 'LineString', coordinates: coords(partes[0]) };
    return { type: 'MultiLineString', coordinates: partes.map(coords) };
}

/** O ponto [lon, lat] está dentro do GeoJSON Polygon ou MultiPolygon (ou na borda)? */
export function contemPonto(geom, [lon, lat]) {
    const p = poligono(geom);
    return p.intersects(fabrica().createPoint(coord([lon, lat])));
}

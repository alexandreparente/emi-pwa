/**
 * Coordenadas com no máximo 9 casas decimais (≈ 0,1 mm), a precisão que o desenho (Terra Draw) aceita; os arquivos
 * carregados podem ter mais. Recebe e devolve uma geometria GeoJSON (cópia): Point, LineString, Polygon, MultiLineString
 * e MultiPolygon.
 */
const r9 = (v) => Math.round(v * 1e9) / 1e9;
const ponto = (p) => [r9(p[0]), r9(p[1])];
const linha = (l) => l.map(ponto);
const area = (p) => p.map(linha);

export function arredondarGeometria(g) {
    if (g.type === 'Point') return { type: 'Point', coordinates: ponto(g.coordinates) };
    if (g.type === 'LineString') return { type: 'LineString', coordinates: linha(g.coordinates) };
    if (g.type === 'Polygon') return { type: 'Polygon', coordinates: area(g.coordinates) };
    if (g.type === 'MultiLineString') return { type: 'MultiLineString', coordinates: g.coordinates.map(linha) };
    if (g.type === 'MultiPolygon') return { type: 'MultiPolygon', coordinates: g.coordinates.map(area) };
    throw new Error('Geometria não suportada no desenho: ' + g.type);
}

/**
 * Coordenadas com no máximo 9 casas decimais (≈ 0,1 mm), a precisão que o desenho (Terra Draw) aceita; os arquivos
 * carregados podem ter mais. Recebe e devolve uma geometria GeoJSON (cópia).
 */
const r9 = (v) => Math.round(v * 1e9) / 1e9;
const ponto = (p) => [r9(p[0]), r9(p[1])];

export function arredondarGeometria(g) {
    if (g.type === 'Point') return { type: 'Point', coordinates: ponto(g.coordinates) };
    if (g.type === 'LineString') return { type: 'LineString', coordinates: g.coordinates.map(ponto) };
    if (g.type === 'Polygon') return { type: 'Polygon', coordinates: g.coordinates.map(a => a.map(ponto)) };
    throw new Error('Geometria não suportada no desenho: ' + g.type);
}

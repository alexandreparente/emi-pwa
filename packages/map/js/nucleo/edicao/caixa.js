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

/* Dado de exemplo do EMILayout: área fictícia, em zona rural de Cristalina/GO */
const { arquivo } = require('./mapa.cjs');
const cx = -47.565, cy = -16.265;
const contorno = [[-.0166, .0052], [-.0008, .0108], [.0142, .0058], [.0156, -.0066], [.0014, -.0112], [-.0140, -.0070], [-.0166, .0052]]
    .map(([x, y]) => [+(cx + x).toFixed(5), +(cy + y).toFixed(5)]);
module.exports = { area: () => arquivo('Área de estudo', [{ type: 'Feature', properties: { name: 'Área de estudo' }, geometry: { type: 'Polygon', coordinates: [contorno] } }]) };

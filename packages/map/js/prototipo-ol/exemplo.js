/** Protótipo com OpenLayers: camada de exemplo (fictícia), com dois polígonos vizinhos, um com furo e um multipolígono de duas partes */
const quadro = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const feicao = (nome, type, coordinates) => ({ type: 'Feature', properties: { nome }, geometry: { type, coordinates } });

export const EXEMPLO = [
    feicao('Lote 1', 'Polygon', [quadro(-47.900, -15.800, -47.896, -15.796)]),
    feicao('Lote 2', 'Polygon', [quadro(-47.896, -15.800, -47.892, -15.796)]),
    feicao('Reserva com furo', 'Polygon', [quadro(-47.900, -15.795, -47.896, -15.791), quadro(-47.8988, -15.7938, -47.8972, -15.7922)]),
    feicao('Gleba em duas partes', 'MultiPolygon', [[quadro(-47.895, -15.795, -47.8938, -15.791)], [quadro(-47.893, -15.795, -47.892, -15.791)]]),
];

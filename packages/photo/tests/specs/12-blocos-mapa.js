/* Web Mercator dos mapas do relatório (Node), pelo OpenLayers (nucleo/geo/geo.js): valores de referência das fórmulas do Web
 * Mercator, ida e volta. */
const path = require('path'), { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

module.exports = {
    nome: 'Mapas do relatório: pixels do Web Mercator',
    async run() {
        const { mapWorldPx, mapLatLon } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/geo/geo.js')).href);
        const perto = (a, b, tol, oque) => afirmar.ok(Math.abs(a - b) <= tol, `${oque}: ${a} (esperado ${b})`);
        const p = mapWorldPx(-7.1, -34.9, 16);
        perto(p.x, 6762150.115555556, 1e-6, 'x'); perto(p.y, 8720342.077119282, 1e-6, 'y');
        const [lat, lon] = mapLatLon(p.x, p.y, 16);
        perto(lat, -7.1, 1e-9, 'latitude de volta'); perto(lon, -34.9, 1e-9, 'longitude de volta');
    }
};

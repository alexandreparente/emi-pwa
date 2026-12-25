/* Web Mercator e escolha dos blocos dos mapas do relatório (Node), pelo OpenLayers (nucleo/geo/geo.js): valores de referência das
 * fórmulas do Web Mercator, ida e volta e os blocos de um mapa, em zoom inteiro, fracionário e acima do nível 19. */
const path = require('path'), { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

module.exports = {
    nome: 'Mapas do relatório: pixels do Web Mercator e blocos que cobrem o mapa',
    async run() {
        const { mapWorldPx, mapLatLon, blocosDoMapa } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/geo/geo.js')).href);
        const perto = (a, b, tol, oque) => afirmar.ok(Math.abs(a - b) <= tol, `${oque}: ${a} (esperado ${b})`);
        const p = mapWorldPx(-7.1, -34.9, 16);
        perto(p.x, 6762150.115555556, 1e-6, 'x'); perto(p.y, 8720342.077119282, 1e-6, 'y');
        const [lat, lon] = mapLatLon(p.x, p.y, 16);
        perto(lat, -7.1, 1e-9, 'latitude de volta'); perto(lon, -34.9, 1e-9, 'longitude de volta');

        // zoom 16: 512 px centrados em (x, y) → colunas 26413 a 26415 e linhas 34062 a 34064, com o 1º bloco antes da borda
        const b = blocosDoMapa(p.x, p.y, 512, 512, 16);
        afirmar.igual([b.z, Math.round(b.lado * 1e6) / 1e6, b.blocos.length], [16, 256, 9], 'nível, lado e quantidade');
        const b0 = b.blocos.reduce((a, c) => (c.x <= a.x && c.y <= a.y ? c : a));
        afirmar.igual([b0.x, b0.y], [Math.floor((p.x - 256) / 256), Math.floor((p.y - 256) / 256)], 'bloco do canto noroeste');
        perto(b0.px, b0.x * 256 - (p.x - 256), 1e-5, 'posição x'); perto(b0.py, b0.y * 256 - (p.y - 256), 1e-5, 'posição y');
        // zoom fracionário: blocos do nível de cima, reduzidos
        const q = mapWorldPx(-7.1, -34.9, 14.5), f = blocosDoMapa(q.x, q.y, 512, 512, 14.5);
        afirmar.igual([f.z, Math.round(f.lado * 1000) / 1000], [15, 181.019], 'zoom 14,5');
        const c = mapWorldPx(-7.1, -34.9, 20);
        afirmar.igual(blocosDoMapa(c.x, c.y, 512, 512, 20).z, 19, 'limite do nível 19');
    }
};

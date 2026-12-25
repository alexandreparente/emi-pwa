/* Coordenadas UTM em SIRGAS 2000 (Node), pelo proj4 (nucleo/geo/utm.js), contra os valores do PROJ 9 (EPSG:4674 para a UTM):
 * dentro do fuso, no hemisfério norte e fora do fuso; ida e volta; zona de uma longitude, inclusive nos limites. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

const PONTOS = [   // nome, lat, lon, zona, E, N
    ['Brasília', -15.8, -47.9, 23, 189303.9156132344, 8251045.076815761],
    ['João Pessoa', -7.115, -34.861, 25, 294466.1026079784, 9213124.702012138],
    ['Boa Vista (norte)', 2.82, -60.67, 20, 759030.3292944817, 311956.4873116806],
    ['10° fora do meridiano central', -10.5, -55, 23, -599495.1274090216, 8821686.027460385],
];

module.exports = {
    nome: 'UTM pelo proj4: valores do PROJ dentro e fora do fuso, nos dois hemisférios, ida e volta; zona',
    async run() {
        vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'base/nucleo/vendor/proj4/proj4.js'), 'utf8'));
        const { toUtm, fromUtm, utmZone } = await import(pathToFileURL(path.join(RAIZ, 'base/nucleo/geo/utm.js')).href);
        for (const [nome, lat, lon, zona, e, n] of PONTOS) {
            const u = toUtm(lat, lon, zona), g = fromUtm(e, n, zona, lat < 0);
            afirmar.perto(u.e, e, 1e-6, nome + ', E'); afirmar.perto(u.n, n, 1e-6, nome + ', N');
            afirmar.igual([u.zone, u.south], [zona, lat < 0], nome + ', zona e hemisfério');
            afirmar.perto(g.lat, lat, 1e-10, nome + ', latitude de volta'); afirmar.perto(g.lon, lon, 1e-10, nome + ', longitude de volta');
        }
        afirmar.igual([-180, -48.0001, -48, -34.861, 179.9, 180].map(utmZone), [1, 22, 23, 25, 60, 60], 'zona da longitude');
    }
};

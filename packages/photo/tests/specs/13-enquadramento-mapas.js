/* Centro e zoom dos mapas do relatório (Node): o automático mostra todos os lugares; o ajuste salvo resiste à retirada de fotos e cai
 * com uma foto em lugar novo; cada mapa tem o seu (js/mapas/enquadramentos.js). */
const path = require('path'), { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

module.exports = {
    nome: 'Mapas do relatório: enquadramento automático e ajuste salvo por mapa',
    async run() {
        const importar = (a) => import(pathToFileURL(path.join(RAIZ, a)).href);
        const { vistaDoMapa, guardarAjuste, apagarAjuste } = await importar('js/mapas/enquadramentos.js');
        const { pontosNaVista, areaDaVista } = await importar('js/nucleo/geo/geo.js');
        const W = 1200, H = 1484, pontos = [[-7, -34], [-7.1, -34.2], [-7.05, -34.1]];
        const auto = vistaDoMapa('A', pontos, W, H);
        const dentro = (v) => pontosNaVista(pontos, v, W, H).every(q => q.x >= 0.1 * W && q.x <= 0.9 * W && q.y >= 0.1 * H && q.y <= 0.9 * H);
        afirmar.ok(dentro(auto), 'todas as fotos no mapa, com margem');
        afirmar.ok(!dentro({ ...auto, z: auto.z + 1 }), 'no maior zoom inteiro em que cabem');
        afirmar.igual(vistaDoMapa('B', [pontos[0]], W, H).z, 16, 'uma foto só: zoom 16');

        const ajuste = { lat: -7.02, lon: -34.05, z: 13.4 };
        guardarAjuste('A', pontos, ajuste);
        afirmar.igual(vistaDoMapa('A', pontos, W, H), ajuste, 'ajuste salvo');
        afirmar.igual(vistaDoMapa('A', pontos.slice(1), W, H), ajuste, 'continua com uma foto a menos');
        afirmar.igual(vistaDoMapa('B', pontos, W, H), auto, 'o ajuste é só daquele mapa');
        afirmar.ok(vistaDoMapa('A', [...pontos, [-8, -35]], W, H).z < auto.z, 'foto em lugar novo: volta o automático');
        guardarAjuste('A', pontos, ajuste);
        apagarAjuste('A');
        afirmar.igual(vistaDoMapa('A', pontos, W, H), auto, 'ajuste apagado: automático');

        const a = areaDaVista(ajuste, W, H), [no, se] = pontosNaVista([a.nw, a.se], ajuste, W, H);
        afirmar.igual([no.x, no.y, se.x, se.y].map(Math.round), [0, 0, W, H], 'área da vista = cantos do mapa');
    }
};

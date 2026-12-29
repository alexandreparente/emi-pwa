/* Mapa base XYZ (Node): a escolha dos blocos pela grade do OpenLayers (nucleo/raster/xyz.js): zoom pela resolução no terreno, colunas e
 * linhas que cobrem o quadro, canto noroeste e limite da quantidade de blocos. */
const path = require('path'), { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

module.exports = {
    nome: 'Mapa base: zoom, blocos e canto do mosaico para um quadro',
    async run() {
        const { planejar, retanguloMercator, urlDoBloco } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/raster/xyz.js')).href);
        // 2 km × 1,4 km em volta de 34,9° O, 7,1° S
        const r = [-3886050.2286852472, -793098.9698726042, -3884050.2286852472, -791698.9698726042];
        const p = planejar(r, 2);
        afirmar.igual([p.z, p.x0, p.x1, p.y0, p.y1], [17, 52826, 52832, 68125, 68129], 'blocos');
        const METADE = Math.PI * 6378137, res = 2 * METADE / 256 / 2 ** 17;
        for (const [a, b, oque] of [[p.res, res, 'm por pixel'], [p.oeste, -METADE + 52826 * 256 * res, 'oeste'], [p.norte, METADE - 68125 * 256 * res, 'norte']])
            afirmar.ok(Math.abs(a - b) < 1e-6, `${oque}: ${a} (esperado ${b})`);
        afirmar.ok(p.oeste <= r[0] && p.norte >= r[3], 'o mosaico cobre o quadro');
        afirmar.igual(planejar(r, 0.05).z, 17, 'limite de 64 blocos: zoom menor que o pedido');
        afirmar.igual(planejar(r, 0.05, 1e6).z, 19, 'sem o limite, o maior zoom');
        afirmar.igual(retanguloMercator({ x0: 0, y0: 0, x1: 10, y1: 20 }, ([e, n]) => [n, -e]), [0, -10, 20, 0], 'retângulo pelas bordas');
        afirmar.igual(urlDoBloco('https://{s}.x.org/{z}/{x}/{y}.png', 3, 4, 3), 'https://b.x.org/3/4/3.png', 'endereço');
    }
};

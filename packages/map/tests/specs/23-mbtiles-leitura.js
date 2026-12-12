/* MBTiles (Node): leitura da tabela tiles (como o QGIS grava) e das tabelas map e images (como a GDAL grava, com a vista
 * tiles), linhas TMS viradas para XYZ, metadados (nome, formato, limites, zooms) e, sem eles, os tirados dos ladrilhos;
 * MBTiles vetorial e arquivo que não é SQLite recusados (nucleo/mbtiles.js). */
const fs = require('fs');
const path = require('path');
const { afirmar, modulo } = require('../lib');

const lanca = (f, re, msg) => { let e = null; try { f(); } catch (x) { e = x; } afirmar.ok(e && re.test(e.message), `${msg}: ${e ? e.message : 'não lançou'}`); };

const FIX = path.join(__dirname, '..', 'fixtures');
const ler = (nome) => { const b = fs.readFileSync(path.join(FIX, nome)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

module.exports = {
    nome: 'MBTiles: tabela tiles e map/images, TMS para XYZ, metadados ou os dos ladrilhos; vetorial e não SQLite recusados',
    async run() {
        const { lerMbtiles } = await modulo('js/nucleo/mbtiles.js');
        const m = lerMbtiles(ler('ladrilhos.mbtiles'));
        afirmar.igual([m.nome, m.formato, m.tipo, m.minzoom, m.maxzoom, m.total], ['Teste', 'png', 'image/png', 9, 10, 5], 'metadados');
        afirmar.ok(Math.abs(m.limites[0] + 48.164062) < 1e-6 && Math.abs(m.limites[3] + 15.623037) < 1e-6, 'limites: ' + m.limites);
        // fixture: z10, x 375–376, y 557–558 (XYZ); a linha de cima vermelha, a de baixo azul; z9 (187, 278) verde
        const cor = (b) => { const B = Buffer.from(b), i = B.indexOf('IDAT'); return [...require('zlib').inflateSync(B.subarray(i + 4, i + 4 + B.readUInt32BE(i - 4))).subarray(1, 4)]; };
        afirmar.igual(cor(m.ladrilho(10, 375, 557)), [220, 30, 30], 'XYZ: linha de cima (y menor) vermelha');
        afirmar.igual(cor(m.ladrilho(10, 376, 558)), [30, 30, 220], 'XYZ: linha de baixo azul');
        afirmar.igual(cor(m.ladrilho(9, 187, 278)), [30, 160, 30], 'zoom 9');
        afirmar.igual(m.ladrilho(10, 375, 1023 - 557), null, 'a linha TMS não é a XYZ');

        const g = lerMbtiles(ler('ladrilhos-gdal.mbtiles'));
        afirmar.igual([g.formato, g.minzoom, g.maxzoom, g.total], ['png', 9, 10, 5], 'GDAL: map e images; zooms dos ladrilhos');
        afirmar.ok(g.limites.every((v, i) => Math.abs(v - m.limites[i]) < 1e-6), 'GDAL: limites dos ladrilhos do maior zoom: ' + g.limites);
        afirmar.igual(cor(g.ladrilho(10, 376, 558)), [30, 30, 220], 'GDAL: mesmo ladrilho');

        lanca(() => lerMbtiles(ler('vetorial.mbtiles')), /vetorial/, 'vetorial recusado');
        lanca(() => lerMbtiles(ler('ortofoto-teste.tif')), /não é um MBTiles/, 'arquivo que não é SQLite');
    },
};

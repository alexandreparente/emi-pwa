/* Separar feições sobrepostas (Node, nucleo/edicao/sobrepostas.js, JSTS): dois quadrados que se sobrepõem viram três, com as
 * áreas certas e a soma igual à da união; um dentro do outro vira dois (o de fora com furo); separados ou iguais, recusado. */
const { afirmar, modulo } = require('../lib');

const quadrado = (x, y, d) => ({ type: 'Polygon', coordinates: [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]] });

module.exports = {
    nome: 'Separar sobrepostas: A sem B, B sem A e A e B; um dentro do outro; separados e iguais recusados',
    async run() {
        const { separarSobrepostas } = await modulo('js/nucleo/edicao/sobrepostas.js');
        const { medir } = await modulo('js/nucleo/geo/feicoes.js');
        const area = (g) => g ? medir(g).areaM2 : 0;
        const lanca = (fn, re, msg) => { let e = null; try { fn(); } catch (x) { e = x; } afirmar.ok(e && re.test(e.message), `${msg}: ${e ? e.message : 'não lançou'}`); };

        // A e B se sobrepõem na metade: A sem B, B sem A e a comum, cada um com 1/3 da união
        const a = quadrado(-47.9, -15.8, 0.002), b = quadrado(-47.899, -15.8, 0.002);
        const r = separarSobrepostas(a, b), aA = area(a);
        afirmar.ok(r.soA && r.soB && r.comum && [r.soA, r.soB, r.comum].every(g => g.type === 'Polygon'), 'três polígonos');
        afirmar.perto(area(r.comum) / aA, 0.5, 0.01, 'a comum tem metade de A');
        afirmar.perto(area(r.soA) / aA, 0.5, 0.01, 'A sem B tem metade de A');
        afirmar.perto(area(r.soB) / aA, 0.5, 0.01, 'B sem A tem metade de B');

        // um dentro do outro: dois (o de fora, com furo, e o de dentro)
        const dentro = separarSobrepostas(quadrado(-47.9, -15.8, 0.004), quadrado(-47.899, -15.799, 0.001));
        afirmar.ok(dentro.soA && !dentro.soB && dentro.soA.coordinates.length === 2, 'um dentro do outro: o de fora com furo, sem "B sem A"');

        lanca(() => separarSobrepostas(a, quadrado(-47.8, -15.8, 0.002)), /não se sobrepõem/, 'separados');
        lanca(() => separarSobrepostas(a, a), /iguais/, 'iguais');
    },
};

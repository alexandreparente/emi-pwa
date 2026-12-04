/* Edição (Node): dividir um polígono por uma linha e unir polígonos vizinhos (JSTS em Albers), histórico de desfazer. */
const { afirmar, modulo } = require('../lib');

module.exports = {
    nome: 'Edição: dividir por linha (2 e 3 partes, furo, linha que não atravessa), unir vizinhos e desfazer/refazer',
    async run() {
        const { dividirPoligono } = await modulo('js/nucleo/edicao/dividir.js');
        const { unirPoligonos } = await modulo('js/nucleo/edicao/unir.js');
        const { contemPonto } = await modulo('js/nucleo/edicao/jsts.js');
        const { criarHistorico } = await modulo('js/nucleo/edicao/historico.js');
        const { medir } = await modulo('js/nucleo/geo/feicoes.js');
        const { deAlbers, paraAlbers } = await modulo('js/nucleo/geo/geometria.js');
        const [x0, y0] = paraAlbers([-7.1, -34.9]);
        const ll = (pts) => pts.map(([x, y]) => { const [lat, lon] = deAlbers([x0 + x, y0 + y]); return [lon, lat]; });
        const poli = (...aneis) => ({ type: 'Polygon', coordinates: aneis.map(a => { const c = ll(a); return [...c, c[0]]; }) });
        const linha = (pts) => ({ type: 'LineString', coordinates: ll(pts) });
        const area = (g) => medir(g).areaM2;
        const quadrado = poli([[0, 0], [100, 0], [100, 100], [0, 100]]);

        // corte reto ao meio, passando da borda
        const meio = dividirPoligono(quadrado, linha([[50, -10], [50, 110]]));
        afirmar.igual(meio.length, 2, 'duas partes');
        meio.forEach((p, i) => afirmar.perto(area(p), 5000, 0.05, `área da parte ${i + 1}`));
        // linha que termina exatamente na borda também corta (as pontas são esticadas)
        afirmar.igual(dividirPoligono(quadrado, linha([[30, 0], [30, 100]])).length, 2, 'linha de borda a borda');
        // zigue-zague que atravessa duas vezes: três partes
        const degrau = dividirPoligono(quadrado, linha([[20, -5], [20, 50], [80, 50], [80, 105]]));
        afirmar.igual(degrau.length, 2, 'linha em degrau: duas partes');
        afirmar.perto(area(degrau[0]) + area(degrau[1]), 10000, 0.1, 'degrau: a soma é a área original');
        const zz = dividirPoligono(quadrado, linha([[-5, 30], [105, 30], [105, 31], [-5, 70]]));
        afirmar.ok(zz.length >= 3, `zigue-zague: ${zz.length} partes`);
        afirmar.perto(zz.reduce((s, p) => s + area(p), 0), 10000, 0.1, 'a soma das partes é a área original');
        // furo continua furo
        const comFuro = poli([[0, 0], [100, 0], [100, 100], [0, 100]], [[40, 40], [60, 40], [60, 60], [40, 60]]);
        const partesFuro = dividirPoligono(comFuro, linha([[-5, 20], [105, 20]]));
        afirmar.perto(partesFuro.reduce((s, p) => s + area(p), 0), 9600, 0.1, 'divisão com furo mantém o furo');
        // linha que não atravessa
        let erro = '';
        try { dividirPoligono(quadrado, linha([[10, 10], [50, 50]])); } catch (e) { erro = e.message; }
        afirmar.ok(/atravessar/.test(erro), 'linha dentro do polígono é recusada: ' + erro);

        // unir as duas metades volta ao quadrado, sem os vértices da antiga divisa
        const unido = unirPoligonos(meio);
        afirmar.perto(area(unido), 10000, 0.05, 'área da união');
        afirmar.ok(unido.coordinates[0].length <= 6, `vértices da união: ${unido.coordinates[0].length}`);
        // fresta de 2 cm é fechada; 1 m não
        const a = poli([[0, 0], [50, 0], [50, 100], [0, 100]]), b = poli([[50.02, 0], [100, 0], [100, 100], [50.02, 100]]), c = poli([[51, 0], [100, 0], [100, 100], [51, 100]]);
        afirmar.perto(area(unirPoligonos([a, b])), 10000, 3, 'fresta de 2 cm fechada');
        erro = '';
        try { unirPoligonos([a, c]); } catch (e) { erro = e.message; }
        afirmar.ok(/não se tocam/.test(erro), 'polígonos separados são recusados: ' + erro);

        // ponto dentro (escolha do vizinho em Unir)
        afirmar.ok(contemPonto(quadrado, ll([[10, 10]])[0]) && !contemPonto(quadrado, ll([[110, 10]])[0]), 'ponto dentro e fora');

        // histórico
        const h = criarHistorico([]);
        afirmar.ok(h.registrar([1]) && h.registrar([1, 2]) && !h.registrar([1, 2]), 'registra só mudanças');
        afirmar.igual(h.desfazer(), [1], 'desfazer');
        afirmar.igual(h.desfazer(), [], 'desfazer até o início');
        afirmar.igual(h.desfazer(), null, 'nada mais a desfazer');
        afirmar.igual(h.refazer(), [1], 'refazer');
        h.registrar([9]);
        afirmar.ok(!h.podeRefazer(), 'mudança nova apaga o que havia para refazer');
    }
};

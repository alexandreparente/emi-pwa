const { areasEstrada, marcar, dados } = require('../dados/mapa.cjs');
const toque = [-34.8632, -7.1445], v = [-34.8668, -7.1418], a = [-34.8606, -7.1408];
module.exports = {
    app: 'map', titulo: 'Corrigir uma área', pagina: 'emimap/edicao.html#vertices',
    resultado: 'a Área 1 fica com um vértice movido e um vértice a mais',
    async preparar(G) { await areasEstrada(G, [-34.8638, -7.1445], 16); await marcar(G, 'Áreas'); },
    async gravar(G) {
        await G.legenda('1. Com a camada selecionada, toque em Editar'); await G.clicar('#ferr-editar', 700);
        await G.legenda('2. Toque na área: os vértices aparecem'); await G.clicar(await G.ponto(toque), 700); await G.espera(700);
        await G.legenda('3. Arraste um vértice para mover'); const p = await G.ponto(v); await G.arrastar(p, [p[0] - 25, p[1] - 50]); await G.espera(500);
        await G.legenda('4. Arraste o ponto do meio para criar um vértice');
        const q = await G.ponto([-34.8676, -7.1456]), r = await G.ponto([-34.8640, -7.1482]), m = [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2];
        await G.arrastar(m, [m[0] - 25, m[1] + 45]); await G.espera(500);
        await G.legenda('5. Toque em Salvar'); await G.clicar('#ferr-salvar', 700);
        await G.legenda('Pronto: o contorno foi corrigido'); await G.espera(1700);
    },
    conferir: async G => {
        const f = (await dados(G, 'Áreas')).feicoes[0], an = f.geometry.coordinates.flat(f.geometry.type === 'MultiPolygon' ? 1 : 0)[0];
        const tem = ([x, y]) => an.some(c => Math.abs(c[0] - x) < 1e-6 && Math.abs(c[1] - y) < 1e-6);
        return an.length === 7 && !tem(v) && tem(a) ? null : an;
    }
};

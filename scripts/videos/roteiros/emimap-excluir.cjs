const { areasEstrada, marcar, dados } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Excluir um vértice e uma feição', pagina: 'emimap/edicao.html#excluir',
    resultado: 'a Área 1 fica com um vértice a menos e a Área 2 sai da camada',
    async preparar(G) { await areasEstrada(G); await marcar(G, 'Áreas'); },
    async gravar(G) {
        await G.legenda('1. Com a camada selecionada, toque em Editar'); await G.clicar('#ferr-editar', 600);
        await G.legenda('2. Toque na área'); await G.clicar(await G.ponto([-34.8632, -7.1445]), 600); await G.espera(300);
        await G.legenda('3. Toque em Excluir vértice e no vértice'); await G.clicar('#ferr-vertice', 600); await G.clicar(await G.ponto([-34.8676, -7.1456]), 700); await G.espera(800);
        await G.legenda('4. Toque em Selecionar e em outra área'); await G.clicar('#ferr-selecionar', 600); await G.clicar(await G.ponto([-34.8605, -7.1498]), 600); await G.espera(300);
        await G.legenda('5. Toque em Excluir'); await G.clicar('#ferr-excluir', 600); await G.espera(500);
        await G.legenda('6. Toque em Salvar'); await G.clicar('#ferr-salvar', 500);
        await G.legenda('Pronto: menos um vértice e menos uma área'); await G.espera(1700);
    },
    conferir: async G => {
        const fs = (await dados(G, 'Áreas')).feicoes, g = fs[0].geometry, an = (g.type === 'MultiPolygon' ? g.coordinates[0] : g.coordinates)[0];
        return fs.length === 2 && an.length === 5 ? null : { n: fs.length, vertices: an.length };
    }
};

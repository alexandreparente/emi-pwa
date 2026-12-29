const { areasEstrada, selecionar, feicoes, editar, salvar } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Mesclar duas áreas', pagina: 'emimap/edicao.html#mesclar',
    resultado: 'a Área 1 e a Área 3 viram uma feição: a camada passa de 3 para 2',
    preparar: G => areasEstrada(G),
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await selecionar(G, 'Áreas');
        await G.legenda('2. Abra Edição e toque em Editar'); await editar(G);
        await G.legenda('3. Toque na primeira área'); await G.clicar(await G.ponto([-34.8636, -7.1446]), 700); await G.espera(300);
        await G.legenda('4. Toque em Mesclar feições'); await G.clicar('#ferr-unir', 700); await G.espera(200);
        await G.legenda('5. Toque na outra área'); await G.clicar(await G.ponto([-34.8570, -7.1430]), 800); await G.espera(900);
        await G.legenda('6. Toque em Editar e em Salvar'); await salvar(G);
        await G.legenda('Pronto: as duas viraram uma só'); await G.espera(1900);
    },
    conferir: async G => { const t = await feicoes(G, 'Áreas'); return /\b2 /.test(t) ? null : t; }
};

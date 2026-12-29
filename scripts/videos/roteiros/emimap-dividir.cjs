const { areasEstrada, selecionar, feicoes, editar, salvar } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Dividir uma área', pagina: 'emimap/edicao.html#dividir',
    resultado: 'a Área 1 vira duas feições: a camada passa de 3 para 4',
    preparar: G => areasEstrada(G, [-34.8625, -7.1465]),
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await selecionar(G, 'Áreas');
        await G.legenda('2. Abra Edição e toque em Editar'); await editar(G);
        await G.legenda('3. Toque na área'); await G.clicar(await G.ponto([-34.8640, -7.1446]));
        await G.legenda('4. Toque em Dividir feições'); await G.clicar('#ferr-dividir');
        await G.legenda('5. Trace a linha de corte e toque de novo no fim'); await G.clicar(await G.ponto([-34.8640, -7.1402]), 700);
        const fim = await G.ponto([-34.8625, -7.1490]); await G.clicar(fim, 800); await G.clicar(fim, 150);
        await G.legenda('O aviso mostra a área de cada parte'); await G.espera(1500);
        await G.legenda('6. Toque em Editar e em Salvar'); await salvar(G);
        await G.legenda('Pronto: a área foi dividida em duas'); await G.espera(1700);
    },
    conferir: async G => { const t = await feicoes(G, 'Áreas'); return /\b4 /.test(t) ? null : t; }
};

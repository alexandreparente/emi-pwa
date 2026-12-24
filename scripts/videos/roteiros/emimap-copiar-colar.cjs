const { loteApp, pontosLote, selecionar, feicoes } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Copiar uma feição para outra camada', pagina: 'emimap/edicao.html#copiar-colar',
    resultado: 'a APP entra na camada Lote, que passa de 1 para 2 feições',
    async preparar(G) { await loteApp(G); },
    async gravar(G) {
        await G.legenda('1. Selecione a camada de origem: APP'); await selecionar(G, 'APP 30 m');
        await G.legenda('2. Dedo parado na APP > Copiar feição'); await G.segurar(await G.ponto(pontosLote.app)); await G.clicar(':visible:text-is("Copiar feição")', 500);
        await G.legenda('3. Selecione a camada de destino: Lote'); await selecionar(G, 'Lote');
        await G.legenda('4. Toque em Editar'); await G.clicar('#ferr-editar');
        await G.legenda('5. Toque em Colar feição'); await G.clicar('#ferr-colar'); await G.espera(700);
        await G.legenda('6. Toque em Salvar'); await G.clicar('#ferr-salvar');
        await G.legenda('Pronto: a APP está na camada do lote'); await G.espera(1700);
    },
    conferir: async G => { const t = await feicoes(G, 'Lote'); return /\b2 /.test(t) ? null : t; }
};

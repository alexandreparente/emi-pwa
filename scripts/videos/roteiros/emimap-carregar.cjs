const { arquivo, areas, vista, dados } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Carregar uma camada', pagina: 'emimap/camadas.html#carregar',
    resultado: 'a camada areas entra na lista, com 3 feições, e o mapa vai até ela',
    preparar: G => vista(G, [-34.8650, -7.1300], 13),
    async gravar(G) {
        await G.legenda('1. Abra o painel'); await G.painel(); await G.espera(400);
        await G.legenda('2. Toque em Carregar camadas e escolha o arquivo'); await G.espera(500);
        await G.arquivo('.drop-btn:has(#camadas-arquivo), .drop-btn', [arquivo('areas', areas)]);
        await G.page.waitForSelector('.camada-item');
        await G.legenda('3. A camada entra na lista'); await G.ir('.camada-item .queue-item-name', 700); await G.espera(1300);
        await G.legenda('4. Feche o painel para ver o mapa'); await G.painel(); await G.espera(1200);
        await G.legenda('Pronto: as três áreas estão no mapa'); await G.espera(1900);
    },
    conferir: async G => { const c = await dados(G, 'areas'); return c && c.feicoes.length === 3 ? null : c; }
};

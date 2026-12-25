const { areasEstrada, selecionar } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Buscar uma feição na camada', pagina: 'emimap/tabela.html#pesquisa',
    resultado: 'o mapa vai até a Área 3, a única de pastagem, e mostra os campos',
    preparar: G => areasEstrada(G, [-34.8640, -7.1480], 14),
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await selecionar(G, 'Áreas');
        await G.legenda('2. Toque na barra do topo e digite'); await G.clicar('#pesquisa-nome', 700); await G.digitar('#pesquisa-campo', 'pastagem'); await G.espera(900);
        await G.legenda('3. Toque no resultado'); await G.clicar('#pesquisa-item-0', 700); await G.espera(1600);
        await G.legenda('Pronto: o mapa vai até a feição'); await G.espera(2000);
    },
    conferir: G => G.page.evaluate(() => { const c = __mapa.emGraus(__mapa.ol.getView().getCenter()); return Math.abs(c[0] + 34.8567) < .003 && Math.abs(c[1] + 7.1432) < .003 ? null : c; })
};

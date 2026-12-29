const { areasEstrada, marcar, selecionar, dados } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Criar uma camada com uma feição', pagina: 'emimap/geoprocessamento.html#selecao',
    resultado: 'camada nova só com a Área 3, com os atributos dela',
    async preparar(G) { await areasEstrada(G); await marcar(G, 'Estrada'); },
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await selecionar(G, 'Áreas');
        await G.legenda('2. Toque em Selecionar e na feição'); if (!await G.page.$('#ferr-selecionar.ativa, #ferr-selecionar[aria-pressed="true"]')) await G.clicar('#ferr-selecionar', 600);
        await G.clicar(await G.ponto([-34.8567, -7.1430]), 700); await G.espera(800);
        await G.legenda('3. Abra Geo > Criar camada da seleção'); await G.clicar('#abre-geo', 600); await G.clicar('#ferr-camada-selecao', 600); await G.espera(700);
        await G.legenda('Pronto: a camada nova entra na lista'); await G.painel(); await G.espera(2200);
    },
    conferir: async G => {
        const n = await G.page.evaluate(() => [...document.querySelectorAll('.camada-item .queue-item-name span:first-child')].map(e => e.textContent.trim()).find(t => !['Áreas', 'Estrada', 'Pontos de vistoria'].includes(t)));
        const c = n && await dados(G, n); return c && c.feicoes.length === 1 && c.feicoes[0].properties.uso === 'Pastagem' ? null : { n, c };
    }
};

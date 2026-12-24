const { areasEstrada, selecionar } = require('../dados/mapa.cjs');
const fonte = '#rot-fonte-poligono-area';
module.exports = {
    app: 'map', titulo: 'Mostrar nomes e medidas no mapa', pagina: 'emimap/rotulos.html#mostrar',
    resultado: 'nome e área em cada polígono, com a área em 18 px',
    preparar: G => areasEstrada(G),
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await selecionar(G, 'Áreas');
        await G.legenda('2. Abra Rótulos'); await G.clicar('#ferr-grupo-rotulos');
        await G.legenda('3. Rótulos das feições mostra o nome'); await G.clicar('#ferr-rotulos', 450); await G.espera(700);
        await G.legenda('4. Rotular medidas mostra a área'); await G.clicar('#ferr-medidas', 450); await G.espera(800);
        await G.legenda('5. Abra Configurações'); await G.clicar('#settings-btn'); await G.legenda('6. Em Rótulos, mude o tamanho da fonte'); await G.clicar('#settings-tab-rotulos', 450);
        await G.clicar(fonte, 500); await G.digitar(fonte, '18'); await G.page.keyboard.press('Tab'); await G.clicar('#settings-close', 500);
        await G.legenda('Pronto: a área aparece maior'); await G.espera(1800);
    },
    conferir: G => G.page.evaluate(() => document.getElementById('rot-fonte-poligono-area').value === '18' && /ha/.test(document.querySelector('.leaflet-container').textContent) ? null : 'sem a área no mapa')
};

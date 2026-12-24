const { areasEstrada, item, marcar, dados } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Mudar a aparência de uma camada', pagina: 'emimap/camadas.html#propriedades',
    resultado: 'camada com o nome Uso do solo, traço de 5 px e o uso como rótulo',
    async preparar(G) {
        await areasEstrada(G); await marcar(G, 'Áreas');
        await G.js('#ferr-grupo-rotulos'); await G.js('#ferr-rotulos'); await G.js('#ferr-grupo-rotulos'); await G.espera(400);
    },
    async gravar(G) {
        await G.legenda('1. Abra o painel'); await G.painel();
        await G.legenda('2. Na camada, toque em Propriedades'); await G.clicar(item('Áreas') + ' [aria-label="Propriedades"]', 700);
        await G.legenda('3. Mude o nome'); await G.clicar('#camada-nome', 450); await G.digitar('#camada-nome', 'Uso do solo');
        await G.legenda('4. Aumente a largura do traço'); await G.clicar('#camada-espessura', 450); await G.digitar('#camada-espessura', '5');
        await G.legenda('5. Em Rótulo, escolha a coluna'); await G.rolar('#camada-rotulo'); await G.escolher('camada-rotulo', 'uso');
        await G.legenda('6. Toque em OK'); await G.clicar('#camada-salvar', 500); await G.painel();
        await G.legenda('Pronto: traço mais largo e o uso no rótulo'); await G.espera(1900);
    },
    conferir: async G => await dados(G, 'Uso do solo') && /Pastagem/.test(await G.page.textContent('.leaflet-container')) ? null : 'sem o nome novo ou sem o rótulo'
};

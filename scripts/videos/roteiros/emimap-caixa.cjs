const { areasEstrada, marcar, selecionar, dados } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Criar a caixa delimitadora de cada área', pagina: 'emimap/geoprocessamento.html#caixa',
    resultado: 'camada nova "Áreas (caixa delimitadora)", com 3 retângulos',
    async preparar(G) { await areasEstrada(G); await marcar(G, 'Estrada'); },
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await selecionar(G, 'Áreas');
        await G.legenda('2. Abra o grupo Geo'); await G.clicar('#abre-geo', 700); await G.espera(400);
        await G.legenda('3. Toque em Caixa delimitadora'); await G.clicar('#ferr-caixa', 700); await G.espera(600);
        await G.legenda('4. Escolha as opções e toque em OK'); await G.ir('label[for="caixa-orientada"]', 600); await G.espera(1100); await G.clicar('#caixa-ok', 600); await G.espera(700);
        await G.legenda('Pronto: camada nova, um retângulo por área'); await G.espera(2300);
    },
    conferir: async G => { const c = await dados(G, 'Áreas (caixa delimitadora)'); return c && c.feicoes.length === 3 && c.tipo === 'poligono' ? null : c; }
};

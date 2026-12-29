const { areasEstrada, marcar, selecionar, dados } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Criar o centroide de cada área', pagina: 'emimap/geoprocessamento.html#centroide',
    resultado: 'camada nova "Áreas (centroide)", com 3 pontos',
    async preparar(G) { await areasEstrada(G); await marcar(G, 'Estrada'); },
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await selecionar(G, 'Áreas');
        await G.legenda('2. Abra o grupo Geo'); await G.clicar('#abre-geo', 700); await G.espera(400);
        await G.legenda('3. Toque em Centroide'); await G.clicar('#ferr-centroide', 700); await G.espera(600);
        await G.legenda('4. Escolha as opções e toque em OK'); await G.ir('label[for="centroide-partes"]', 600); await G.espera(1100); await G.clicar('#centroide-ok', 600); await G.espera(700);
        await G.legenda('Pronto: uma camada nova, com um ponto por área'); await G.espera(2300);
    },
    conferir: async G => { const c = await dados(G, 'Áreas (centroide)'); return c && c.feicoes.length === 3 && c.tipo === 'ponto' ? null : c; }
};

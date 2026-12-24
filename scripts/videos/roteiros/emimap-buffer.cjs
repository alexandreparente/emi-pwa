const { areasEstrada, marcar, selecionar, feicoes } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Buffer de um lado da linha', pagina: 'emimap/geoprocessamento.html#buffer',
    resultado: 'camada nova "Estrada (buffer)", só do lado direito da linha',
    async preparar(G) { await areasEstrada(G, [-34.8725, -7.1485]); await marcar(G, 'Áreas'); },
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await selecionar(G, 'Estrada');
        await G.legenda('2. Abra Ferramentas e toque em Buffer'); await G.clicar('#ferr-ferramentas', 700); await G.clicar('#ferr-buffer', 600);
        await G.legenda('3. Informe a distância, em metros'); await G.clicar('#buffer-distancia', 600); await G.digitar('#buffer-distancia', '50'); await G.espera(400);
        await G.legenda('4. Escolha o lado: Esquerda, Direita ou Ambos'); await G.clicar('label[for="buffer-lados-direita"]', 600); await G.espera(700);
        await G.legenda('5. Toque em OK'); await G.clicar('#buffer-ok', 600);
        await G.legenda('Pronto: o buffer está em uma camada nova'); await G.ir([120, 620], 500); await G.espera(2000);
    },
    conferir: async G => await feicoes(G, 'Estrada (buffer)') ? null : 'sem a camada Estrada (buffer)'
};

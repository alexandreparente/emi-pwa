const { carregar, areas, estilo, marcar, vista, selecionar, dados } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Mesclar duas camadas', pagina: 'emimap/geoprocessamento.html#mesclar-camadas',
    resultado: 'camada nova com as 3 feições das camadas Norte e Sul',
    async preparar(G) {
        await carregar(G, { Norte: [areas[0], areas[2]], Sul: [areas[1]] });
        await estilo(G, 'Norte', { cor: '#168821', transparencia: 70, traco: 2.5 }); await estilo(G, 'Sul', { cor: '#d11507', transparencia: 70, traco: 2.5 });
        await marcar(G, 'Sul'); await vista(G, [-34.8615, -7.1465], 15);
    },
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await selecionar(G, 'Norte');
        await G.legenda('2. Abra Ferramentas > Mesclar camadas'); await G.clicar('#ferr-ferramentas', 700); await G.clicar('#ferr-mesclar-camadas', 600); await G.espera(300);
        await G.legenda('3. Escolha a outra camada'); await G.ir('#mesclar-camada-ds', 700); await G.espera(1000);
        await G.legenda('4. Toque em OK'); await G.clicar('#mesclar-ok', 600); await G.espera(700);
        await G.legenda('Pronto: a camada nova tem as três áreas'); await G.painel(); await G.espera(2300);
    },
    conferir: async G => { const c = await dados(G, 'Norte (mesclada com Sul)'); return c && c.feicoes.length === 3 ? null : c; }
};

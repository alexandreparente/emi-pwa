const path = require('path');
const { vista, item, dados } = require('../dados/mapa.cjs');
const PDF = path.join(__dirname, '../dados/carta-imagem.pdf');
module.exports = {
    app: 'map', titulo: 'Ver um GeoPDF sobre o mapa', pagina: 'emimap/imagens.html#geopdf',
    resultado: 'a folha entra no lugar certo e, depois, fica só o mapa, sem as margens',
    preparar: G => vista(G, [-47.5650, -16.2700], 13),
    async gravar(G) {
        await G.legenda('1. Abra o painel'); await G.painel();
        await G.legenda('2. Toque em Carregar camadas e escolha o PDF'); await G.espera(400);
        await G.arquivo('.drop-btn', [PDF]);
        await G.page.waitForSelector('.camada-imagem'); await G.painel(); await G.espera(300);
        await G.legenda('A folha inteira aparece no lugar certo'); await G.espera(1900);
        await G.legenda('3. No painel, toque em Propriedades'); await G.painel(); await G.clicar(item('carta-imagem') + ' [aria-label="Propriedades"]', 600);
        await G.legenda('4. Em Mostrar, escolha Só o mapa'); await G.escolher('camada-recorte', 'mapa');
        await G.legenda('5. Toque em OK'); await G.clicar('#camada-salvar', 450); await G.painel();
        await G.legenda('Pronto: só o mapa, sem as margens'); await G.espera(2000);
    },
    conferir: async G => { const c = await dados(G, 'carta-imagem'); return c && c.imagem && c.imagem.recorte === 'mapa' ? null : c; }
};

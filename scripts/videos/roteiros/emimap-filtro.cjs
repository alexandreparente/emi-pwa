const { areasEstrada, nome, feicoes } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Filtrar as feições de uma camada', pagina: 'emimap/tabela.html#filtro',
    resultado: 'só as duas áreas de mata aparecem; a lista diz "filtrada"',
    preparar: G => areasEstrada(G),
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await G.painel(); await G.clicar(nome('Áreas'));
        await G.legenda('2. Abra a Tabela de atributos'); await G.clicar('.painel-aba[data-parte="tabela"]', 500); await G.espera(300);
        await G.legenda('3. Toque em Filtro'); await G.clicar('#tabela-filtro', 500);
        await G.legenda('4. Escolha a coluna, a regra e o valor'); await G.escolher('filtro-coluna', 'uso'); await G.clicar('#filtro-valor', 450); await G.digitar('#filtro-valor', 'mata');
        await G.legenda('5. Toque em Adicionar e feche'); await G.clicar('#filtro-adicionar', 500); await G.espera(400); await G.clicar('#filtro-dialog .br-button.primary:text-is("Fechar")', 500);
        await G.legenda('Pronto: só as áreas de mata aparecem'); await G.painel(); await G.espera(1700);
    },
    conferir: async G => { const t = await feicoes(G, 'Áreas'); return /filtrada/.test(t) ? null : t; }
};

const { areasEstrada, nome, dados, salvar } = require('../dados/mapa.cjs');
const celula = k => `tr.tabela-linha:nth-child(${k}) input.tabela-campo[data-coluna="vistoria"]`;
module.exports = {
    app: 'map', titulo: 'Criar uma coluna e preencher', pagina: 'emimap/tabela.html#coluna',
    resultado: 'coluna vistoria criada, com valor em duas feições',
    preparar: G => areasEstrada(G),
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await G.painel(); await G.clicar(nome('Áreas'), 500);
        await G.legenda('2. Abra a Tabela de atributos'); await G.clicar('.painel-aba[data-parte="tabela"]', 450);
        await G.legenda('3. Toque em Editar e em Criar coluna'); await G.clicar('#tabela-editar', 450); await G.clicar('#tabela-criar-coluna', 450);
        await G.legenda('4. Dê o nome e toque em OK'); await G.clicar('#coluna-nome', 400); await G.digitar('#coluna-nome', 'vistoria'); await G.clicar('#coluna-ok', 450);
        await G.legenda('5. Preencha as células');
        for (const [k, t] of [[1, 'feita'], [2, 'falta']]) { await G.clicar(celula(k), 450); await G.digitar(celula(k), t); await G.page.keyboard.press('Enter'); }
        await G.legenda('6. Toque em Editar e em Salvar'); await salvar(G, '#tabela-editar');
        await G.legenda('Pronto: a coluna está na camada'); await G.espera(1500);
    },
    conferir: async G => { const c = await dados(G, 'Áreas'); return c.feicoes.filter(f => /feita|falta/.test(f.properties.vistoria)).length === 2 ? null : c.feicoes.map(f => f.properties); }
};

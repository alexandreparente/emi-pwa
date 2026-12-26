/* Sempre há uma camada selecionada (Chromium): a criada ou aberta, também com outra em edição (que segue em edição, inerte);
 * remover uma não selecionada não muda a seleção; remover a selecionada passa à primeira da lista; sem camadas, a trilha; e
 * a feição escolhida na camada de antes deixa de ser a atual. */
const { afirmar, tocarFerramenta } = require('../lib');
const { abrirMapa } = require('./01-carga');

const arquivo = (nome, x) => ({ name: nome + '.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: { nome }, geometry: { type: 'Polygon', coordinates: [[[x, -15.8], [x + 0.01, -15.8], [x + 0.01, -15.79], [x, -15.79], [x, -15.8]]] } }] })) });

module.exports = {
    nome: 'Sempre há uma camada selecionada: a nova, a primeira da lista ao remover a selecionada, ou a trilha',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const estado = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const nome = (id) => (state.camadas.find(c => c.id === id) || { nome: id }).nome;
            return { lista: state.camadas.map(c => c.nome), sel: nome(state.selecionada), editando: nome(state.editando), atual: state.feicaoAtual && nome(state.feicaoAtual.camada),
                naTela: [...document.querySelectorAll('.camada-item.active .camada-titulo')].map(e => e.textContent) };
        });
        const n = (q) => page.waitForFunction((k) => document.querySelectorAll('.camada-item[data-camada]').length === k, q);
        const linha = (nome) => `.camada-item:has(.camada-titulo:text-is("${nome}"))`;
        const remover = async (nome, sobram) => {
            await page.click(linha(nome) + ' .queue-item-remove');
            await page.click('.pergunta-dialog[open] .br-modal-footer .br-button:has-text("Excluir")');   // Excluir ou Excluir mesmo assim
            await n(sobram);
        };
        const escolherFeicao = () => page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js');
            state.feicaoAtual = { camada: state.selecionada, chave: 0 }; bus.emit('feicao-atual', state.feicaoAtual); });

        afirmar.igual((await estado()).sel, null, 'lista vazia: nada selecionado');
        for (const [i, nome] of ['a', 'b', 'c'].entries()) {
            await page.setInputFiles('#camadas-arquivo', arquivo(nome, -47.9 + i * 0.02));
            await n(i + 1);
        }
        let e = await estado();
        afirmar.igual([e.lista, e.sel, e.naTela], [['c', 'b', 'a'], 'c', ['c']], 'a camada aberta fica selecionada');

        // remover: a não selecionada não muda a seleção; a selecionada passa à primeira
        await page.click(linha('a') + ' .queue-item-name');
        await escolherFeicao();
        await remover('b', 2);
        e = await estado();
        afirmar.igual([e.sel, e.atual], ['a', 'a'], 'remover a não selecionada: a camada e a feição escolhidas continuam');
        await remover('a', 1);
        e = await estado();
        afirmar.igual([e.sel, e.atual, e.naTela], ['c', null, ['c']], 'remover a selecionada: a primeira da lista, sem feição escolhida');

        // operação que cria camada: a nova selecionada, e a feição da de origem deixa de ser a atual
        await escolherFeicao();
        await tocarFerramenta(page, 'duplicar');
        await n(2);
        e = await estado();
        afirmar.igual([e.sel, e.atual], ['c (cópia)', null], 'a cópia fica selecionada e a feição da original deixa de estar escolhida');

        // com uma camada em edição: a nova também é selecionada, e a edição continua
        await page.click(linha('c') + ' .queue-item-name');
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.camada-em-edicao');
        await tocarFerramenta(page, 'duplicar');
        await n(3);
        e = await estado();
        afirmar.igual([e.sel, e.editando], ['c (cópia) (2)', 'c'], 'operação durante a edição: a nova selecionada, a outra segue em edição');
        await page.setInputFiles('#camadas-arquivo', arquivo('d', -47.8));
        await n(4);
        e = await estado();
        afirmar.igual([e.sel, e.editando], ['d', 'c'], 'arquivo aberto durante a edição: a nova selecionada, a outra segue em edição');
        await page.click(linha('c') + ' .queue-item-name');
        afirmar.igual(await page.getAttribute('#ferr-editar', 'aria-pressed'), 'true', 'de volta à camada em edição, as ferramentas de edição voltam');

        // sem camadas, a trilha; apagada, nada; com camadas, apagar a trilha selecionada passa à primeira
        for (const [nome, sobram] of [['c', 3], ['d', 2], ['c (cópia)', 1], ['c (cópia) (2)', 0]]) await remover(nome, sobram);
        afirmar.igual((await estado()).sel, null, 'sem camadas nem trilha: nada selecionado');
        const trilha = (pontos) => page.evaluate(async (p) => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js');
            state.trilha = p; bus.emit('trilha', p); }, pontos);
        const PONTOS = [{ lat: -15.8, lon: -47.9, t: 1 }, { lat: -15.81, lon: -47.9, t: 2 }];
        await trilha(PONTOS);
        afirmar.igual((await estado()).sel, 'trilha', 'só a trilha: selecionada');
        await page.setInputFiles('#camadas-arquivo', arquivo('e', -47.8));
        await n(2);
        afirmar.igual((await estado()).sel, 'e', 'a camada aberta toma o lugar da trilha');
        await page.click('.camada-trilha .queue-item-name');
        await trilha([]);
        afirmar.igual((await estado()).sel, 'e', 'trilha selecionada apagada: a primeira camada');
        afirmar.semErros(erros);
        await page.close();
    }
};

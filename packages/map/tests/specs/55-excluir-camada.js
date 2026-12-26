/* Excluir a camada (Chromium): os botões da janela conforme a situação (sem alterações, vazia, nova, de arquivo alterada, já
 * salva em arquivo, com edição não salva); Salvar em arquivo baixa e pede a confirmação; a marca volta ao recarregar. */
const { afirmar, mapaPronto, tocarFerramenta } = require('../lib');
const { abrirMapa } = require('./01-carga');

const arquivo = (nome, x) => ({ name: nome + '.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: { nome }, geometry: { type: 'Polygon', coordinates: [[[x, -15.8], [x + 0.01, -15.8], [x + 0.01, -15.79], [x, -15.79], [x, -15.8]]] } }] })) });

module.exports = {
    nome: 'Excluir camada: botões conforme a situação, Salvar em arquivo com nova confirmação, descartar e salvar a edição',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const n = (q) => page.waitForFunction((k) => document.querySelectorAll('.camada-item[data-camada]').length === k, q);
        const linha = (nome) => `.camada-item:has(.camada-titulo:text-is("${nome}"))`;
        const janela = async () => {
            await page.waitForSelector('.pergunta-dialog[open]');
            return page.evaluate(() => { const d = document.querySelector('.pergunta-dialog[open]');
                return { texto: d.querySelector('.pergunta-texto').textContent, botoes: [...d.querySelectorAll('.br-modal-footer .br-button')].map(b => b.textContent.trim()) }; });
        };
        const excluir = async (nome) => { await page.click(linha(nome) + ' .queue-item-remove'); return janela(); };
        const responder = (rotulo) => page.click(`.pergunta-dialog[open] .br-modal-footer .br-button:text-is("${rotulo}")`);
        const editar = async (nome, valor) => {
            await page.click(linha(nome) + ' .queue-item-name');
            await tocarFerramenta(page, 'editar');
            await page.waitForSelector('.camada-em-edicao');
            await page.evaluate(async (v) => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); bus.emit('atributos', state.rascunho[0].id, { nome: v }); }, valor);
        };
        const estado = () => page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return { editando: !!state.editando, camadas: state.camadas.map(c => `${c.nome}:${c.feicoes.map(f => f.properties.nome)}:${c.semArquivo}`) }; });
        const SIMPLES = ['Cancelar', 'Excluir'], FALTA = ['Cancelar', 'Excluir mesmo assim', 'Salvar em arquivo'], EDICAO = ['Cancelar', 'Descartar edição', 'Salvar edição'];

        await page.setInputFiles('#camadas-arquivo', arquivo('a', -47.9));
        await n(1);

        // sem alterações: confirmação simples; Cancelar mantém
        let j = await excluir('a');
        afirmar.igual(j.botoes, SIMPLES, 'de arquivo, sem alterações');
        await responder('Cancelar');

        // edição não salva: Cancelar mantém tudo; Descartar edição perde só a edição (a camada fica, até confirmar)
        await editar('a', 'a2');
        j = await excluir('a');
        afirmar.igual(j.botoes, EDICAO, 'com edição não salva');
        await responder('Cancelar');
        afirmar.igual((await estado()).editando, true, 'Cancelar: a edição continua');
        await excluir('a');
        await responder('Descartar edição');
        j = await janela();
        afirmar.igual(j.botoes, SIMPLES, 'descartada a edição, a camada está como no arquivo');
        await responder('Cancelar');
        afirmar.igual(await estado(), { editando: false, camadas: ['a:a:false'] }, 'só a edição foi descartada');

        // Salvar edição: a camada passa a ter alterações fora do arquivo
        await editar('a', 'a3');
        await excluir('a');
        await responder('Salvar edição');
        j = await janela();
        afirmar.ok(j.botoes.join() === FALTA.join() && /arquivo original/.test(j.texto), 'de arquivo, alterada: ' + JSON.stringify(j));
        await responder('Cancelar');
        afirmar.igual((await estado()).camadas, ['a:a3:true'], 'a edição foi salva na camada');
        await tocarFerramenta(page, 'editar');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));

        // a marca volta ao recarregar
        await page.waitForTimeout(300);
        await page.reload();
        await mapaPronto(page);
        await n(1);
        afirmar.igual((await estado()).camadas, ['a:a3:true'], 'a marca de não salva em arquivo volta ao recarregar');

        // camada nova (cópia): Excluir mesmo assim
        await tocarFerramenta(page, 'duplicar');
        await n(2);
        j = await excluir('a (cópia)');
        afirmar.ok(j.botoes.join() === FALTA.join() && /só existe neste aplicativo/.test(j.texto), 'camada nova: ' + JSON.stringify(j));
        await responder('Excluir mesmo assim');
        await n(1);

        // Salvar em arquivo: baixa e pergunta de novo; Cancelar mantém a camada, já sem aviso; depois, exclui
        await excluir('a');
        const [dl] = await Promise.all([page.waitForEvent('download'), responder('Salvar em arquivo')]);
        afirmar.ok(/^a-.*\.geojson$/.test(dl.suggestedFilename()), 'baixa o GeoJSON: ' + dl.suggestedFilename());
        j = await janela();
        afirmar.ok(j.botoes.join() === SIMPLES.join() && /Confira se o arquivo/.test(j.texto), 'pede a confirmação depois de salvar: ' + JSON.stringify(j));
        await responder('Cancelar');
        afirmar.igual((await estado()).camadas, ['a:a3:false'], 'a camada continua, já salva em arquivo');
        j = await excluir('a');
        afirmar.igual(j.botoes, SIMPLES, 'já salva em arquivo');
        await responder('Excluir');
        await n(0);

        // nova e vazia: confirmação simples
        await tocarFerramenta(page, 'nova');
        await page.fill('#camada-nova-nome', 'vazia');
        await page.click('#camada-nova-ok');
        await n(1);
        j = await excluir('vazia');
        afirmar.igual(j.botoes, SIMPLES, 'nova e vazia');
        await responder('Excluir');
        await n(0);
        afirmar.igual((await estado()).editando, false, 'a edição dela termina');
        afirmar.semErros(erros);
        await page.close();
    }
};

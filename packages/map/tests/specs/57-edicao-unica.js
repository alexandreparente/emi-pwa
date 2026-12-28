/* Edição única (Chromium): a barra de ferramentas, a tabela e Identificar feição têm o mesmo estado de edição; com a camada em
 * edição, os campos da feição escolhida já vêm abertos; ao terminar, a feição continua escolhida. */
const { afirmar, aba, mapaPronto, tocarFerramenta } = require('../lib');
const { abrirMapa } = require('./01-carga');

const lote = (nome, x) => ({ type: 'Feature', properties: { nome, hectares: 1 }, geometry: { type: 'Polygon', coordinates: [[[x, -15.8], [x + 0.01, -15.8], [x + 0.01, -15.79], [x, -15.79], [x, -15.8]]] } });
const ARQUIVO = { name: 'lotes.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [lote('A', -47.9), lote('B', -47.88)] })) };

module.exports = {
    nome: 'Edição única: barra, tabela e Identificar juntos; campos abertos sem outro toque; a feição continua escolhida ao terminar',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        await mapaPronto(page);
        await page.setInputFiles('#camadas-arquivo', ARQUIVO);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        const ligado = (id) => page.getAttribute('#' + id, 'aria-pressed');
        const escolher = (i) => page.evaluate(async (k) => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js');
            const c = state.camadas[0]; state.feicaoAtual = { camada: c.id, chave: state.editando ? state.rascunho[k].id : k }; bus.emit('feicao-atual', state.feicaoAtual); }, i);
        const nomes = () => page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return { rascunho: state.rascunho.map(f => f.properties.nome), camada: state.camadas[0].feicoes.map(f => f.properties.nome), atual: state.feicaoAtual && state.feicaoAtual.chave }; });
        const NOME = '#identificar-corpo .tabela-campo[data-coluna="nome"]';

        // o botão fica em uma barra de ferramentas, como o da tabela
        afirmar.ok(await page.evaluate(() => !!document.querySelector('.tabela-botoes[role="toolbar"] > #identificar-editar') && !!document.querySelector('.tabela-botoes[role="toolbar"] > #tabela-editar')), 'Editar em uma barra de ferramentas nos dois painéis');

        // sem botão Salvar na barra de ferramentas nem nos painéis
        afirmar.igual(await page.evaluate(() => [...document.querySelectorAll('.caixa-ferramentas button, .card-camadas button')].filter(b => /^Salvar/.test(b.getAttribute('aria-label') || b.textContent.trim())).map(b => b.id)), [], 'sem botão Salvar da edição');

        // edição ligada na barra de ferramentas: tabela e Identificar já em edição, com os campos da feição abertos
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.camada-em-edicao', { state: 'attached' });
        await escolher(0);
        await aba(page, 'tabela');
        await page.mouse.move(700, 400);
        await page.waitForTimeout(250);   // a transição do fundo
        const fundo = (id) => page.evaluate((i) => getComputedStyle(document.getElementById(i)).backgroundColor, id);
        // o amarelo da linha da camada em edição (não selecionada na lista), nos três botões
        const amarelo = await page.evaluate(() => { const d = document.createElement('div'); d.style.background = 'var(--ui-aviso-fundo)'; document.body.append(d);
            const cor = getComputedStyle(d).backgroundColor; d.remove(); return cor; });
        afirmar.igual([await fundo('ferr-editar'), await fundo('tabela-editar')], [amarelo, amarelo], 'Editar em amarelo translúcido na barra e na tabela');
        afirmar.ok(await ligado('tabela-editar') === 'true' && await page.isVisible('#tabela .tabela-campo'), 'tabela em edição');
        await aba(page, 'identificar');
        afirmar.ok(await ligado('identificar-editar') === 'true' && await page.inputValue(NOME) === 'A', 'Identificar em edição, sem outro toque');

        await page.mouse.move(700, 400);
        await page.waitForTimeout(250);
        afirmar.igual(await fundo('identificar-editar'), amarelo, 'Editar em amarelo translúcido em Identificar');

        // o campo entra ao sair dele, também quando outra feição é escolhida com ele aberto; desfazer volta o valor no painel
        await page.click(NOME);
        await page.keyboard.press('Control+a');
        await page.keyboard.type('A1');
        await escolher(1);
        afirmar.igual(await nomes().then(n => n.rascunho), ['A1', 'B'], 'o valor digitado entra na feição dele, não na nova escolhida');
        afirmar.igual(await page.inputValue(NOME), 'B', 'o painel passa à feição escolhida, com os campos abertos');
        await page.fill(NOME, 'B1');
        await page.press(NOME, 'Enter');
        afirmar.igual(await nomes().then(n => n.rascunho), ['A1', 'B1'], 'Enter: entra na edição');
        await page.click('#ferr-desfazer');
        await page.waitForFunction((s) => document.querySelector(s) && document.querySelector(s).value === 'B', NOME);
        await page.fill('#identificar-corpo .tabela-campo[data-coluna="hectares"]', 'abc');
        await page.press('#identificar-corpo .tabela-campo[data-coluna="hectares"]', 'Enter');
        afirmar.igual(await page.inputValue('#identificar-corpo .tabela-campo[data-coluna="hectares"]'), '1', 'número inválido: volta ao valor anterior');

        // durante a edição não se salva: Ctrl+S não grava
        await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true })));
        afirmar.igual(await nomes().then(n => n.camada), ['A', 'B'], 'nada gravado durante a edição');

        // Salvar do rodapé com mudança não salva: GeoJSON e KML saem sem ela, com o aviso
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);
        const FORA = /mudanças não salvas da edição ficaram de fora/;
        for (const item of ['geojson', 'kml']) {
            await page.evaluate(() => { document.querySelector('#toast .message-body').textContent = ''; });
            await page.click('#exportar-btn');
            const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportar-' + item)]);
            const conteudo = require('fs').readFileSync(await dl.path(), 'utf8');
            afirmar.ok(!conteudo.includes('A1') && FORA.test(await toast()), `${item}: sem a mudança, com o aviso: ` + await toast());
        }

        // desligar no Identificar termina a edição em todos, pergunta se salva e mantém a feição escolhida, em leitura
        await page.click('#identificar-editar');
        await page.click('.pergunta-dialog[open] .br-button:text-is("Salvar")');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        afirmar.igual(await nomes(), { rascunho: [], camada: ['A1', 'B'], atual: 1 }, 'edição salva, com a feição ainda escolhida');
        afirmar.ok(await ligado('identificar-editar') === 'false' && await ligado('ferr-editar') === 'false' && !(await page.$('#identificar-corpo .tabela-campo'))
            && /feição 2$/.test(await page.innerText('#identificar-titulo')), 'todos fora da edição; os valores voltam à leitura');

        // sem mudança não salva, sem o aviso
        await page.evaluate(() => { document.querySelector('#toast .message-body').textContent = ''; });
        await page.click('#exportar-btn');
        const [salvo] = await Promise.all([page.waitForEvent('download'), page.click('#exportar-geojson')]);
        afirmar.ok(require('fs').readFileSync(await salvo.path(), 'utf8').includes('A1') && !FORA.test(await toast()), 'edição salva: o arquivo tem a mudança, sem aviso');

        // ligar no Identificar liga também a barra de ferramentas e a tabela
        afirmar.ok(await fundo('ferr-editar') !== amarelo, 'fora da edição, sem o amarelo');
        await page.click('#identificar-editar');
        await page.waitForSelector(NOME);
        afirmar.igual(await ligado('ferr-editar'), 'true', 'barra de ferramentas em edição');
        await aba(page, 'tabela');
        afirmar.igual(await ligado('tabela-editar'), 'true', 'tabela em edição');
        afirmar.semErros(erros);
        await page.close();
    }
};

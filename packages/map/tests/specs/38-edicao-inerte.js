/* Camada em edição com outra camada selecionada na lista (Chromium): a edição continua, mas o desenho fica inerte, no
 * estilo da camada (sem o laranja da edição); só a camada selecionada se seleciona no mapa, também por baixo da em
 * edição; Editar e as ferramentas refletem a selecionada; Ctrl+Z não mexe na em edição; a linha da lista diz "mudanças não
 * salvas"; voltar à camada em edição traz as ferramentas e a feição que estava selecionada; Editar na outra pergunta se
 * salva a em edição e passa a editar a outra. */
const { afirmar, ligarSelecionar, tocarFerramenta } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quadrado = (x0, y0, d, nome) => ({ type: 'Feature', properties: { nome }, geometry: { type: 'Polygon', coordinates: [[[x0, y0], [x0 + d, y0], [x0 + d, y0 + d], [x0, y0 + d], [x0, y0]]] } });
const geo = (features) => Buffer.from(JSON.stringify({ type: 'FeatureCollection', features }));
const LARANJA = '#ff7a00';

module.exports = {
    nome: 'Edição inerte: com outra camada selecionada, a em edição não responde e as ferramentas refletem a selecionada',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const estado = () => page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const nome = (id) => (state.camadas.find(c => c.id === id) || {}).nome || null;
            return { editando: nome(state.editando), selecionada: nome(state.selecionada), atual: state.feicaoAtual && { camada: nome(state.feicaoAtual.camada), chave: state.feicaoAtual.chave },
                ferramenta: state.ferramenta, rascunho: state.rascunho.map(f => f.properties.nome), pendente: state.pendente }; });
        const laranjas = () => page.evaluate((c) => [...__formas()].filter(p => (p.getAttribute('stroke') || '').toLowerCase() === c).length, LARANJA);
        const visivel = (id) => page.isVisible(id);
        // a azul (embaixo) é grande; a amarela, menor, por cima do meio dela
        await page.setInputFiles('#camadas-arquivo', { name: 'azul.geojson', mimeType: 'application/geo+json', buffer: geo([quadrado(-47.95, -15.85, 0.1, 'Azul 1')]) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.setInputFiles('#camadas-arquivo', { name: 'amarela.geojson', mimeType: 'application/geo+json', buffer: geo([quadrado(-47.91, -15.81, 0.02, 'Amarela 1')]) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 2);
        await page.click('#mapa-ajustar');
        await page.waitForTimeout(500);
        const meio = await page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const id = state.camadas.find(c => c.nome === 'amarela').id, r = __formas(`camada-${id}`)[0].getBoundingClientRect();
            return [r.x + r.width / 2, r.y + r.height / 2]; });

        // edita a amarela, seleciona a feição e muda um atributo (mudança não salva)
        await page.click('.camada-item[data-camada]:has-text("amarela") .queue-item-name');
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.camada-em-edicao');
        afirmar.ok((await laranjas()) > 0, 'em edição, o desenho em laranja');
        await ligarSelecionar(page);
        await page.mouse.click(...meio);
        await page.waitForTimeout(300);
        const sel = (await estado()).atual;
        afirmar.ok(sel && sel.camada === 'amarela', 'feição da amarela selecionada no desenho');
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); bus.emit('atributos', state.rascunho[0].id, { nome: 'Amarela mudada' }); });

        // seleciona a azul na lista: a amarela segue em edição, inerte
        await page.click('.camada-item[data-camada]:has-text("azul") .queue-item-name');
        await page.waitForTimeout(300);
        let e = await estado();
        afirmar.ok(e.editando === 'amarela' && e.selecionada === 'azul' && e.pendente, 'a amarela continua em edição, com a mudança: ' + JSON.stringify(e));
        afirmar.ok(!e.atual, 'a feição da amarela sai da seleção');
        afirmar.igual(await laranjas(), 0, 'inerte, a amarela fica no estilo dela, sem o laranja da edição');
        afirmar.ok(await page.evaluate(() => document.getElementById('ferr-editar').getAttribute('aria-pressed') === 'false') && !(await page.isDisabled('#ferr-editar')), 'Editar reflete a azul: desligado e ativo');
        for (const b of ['salvar', 'desfazer', 'poligono', 'excluir']) afirmar.ok(await page.isDisabled('#ferr-' + b), 'as ferramentas de edição ficam inativas: ' + b);
        afirmar.ok(/mudanças não salvas/.test(await page.innerText('.camada-em-edicao')), 'a linha da amarela diz "mudanças não salvas"');

        // tocar no meio (amarela por cima da azul) escolhe a feição da azul
        await page.mouse.click(...meio);
        await page.waitForTimeout(300);
        e = await estado();
        afirmar.ok(e.atual && e.atual.camada === 'azul', 'só a azul se seleciona, também por baixo da amarela: ' + JSON.stringify(e.atual));
        // Ctrl+Z não desfaz nada na amarela
        await page.keyboard.press('Control+z');
        await page.waitForTimeout(200);
        afirmar.igual((await estado()).rascunho, ['Amarela mudada'], 'Ctrl+Z com a azul selecionada não mexe na amarela');

        // volta à amarela: ferramentas e a feição selecionada de volta
        await page.click('.camada-item[data-camada]:has-text("amarela") .queue-item-name');
        await page.waitForTimeout(300);
        e = await estado();
        afirmar.ok(e.atual && e.atual.camada === 'amarela' && e.atual.chave === sel.chave, 'a feição que estava selecionada volta selecionada: ' + JSON.stringify(e.atual));
        afirmar.ok(await visivel('#ferr-salvar') && !(await page.isDisabled('#ferr-salvar')) && !(await page.isDisabled('#ferr-desfazer')) && await page.evaluate(() => document.getElementById('ferr-editar').getAttribute('aria-pressed') === 'true'), 'Editar ligado e as ferramentas de edição de volta');
        // a feição volta selecionada: no vermelho da seleção (o laranja é o das não selecionadas)
        afirmar.ok(await page.evaluate(() => __formas('desenho').some(p => p.getAttribute('stroke') === '#e52207')), 'o desenho volta às cores da edição');
        await page.keyboard.press('Control+z');
        await page.waitForTimeout(200);
        afirmar.igual((await estado()).rascunho, ['Amarela 1'], 'na amarela, Ctrl+Z desfaz a mudança (o histórico ficou)');

        // Editar na azul: pergunta se salva a amarela e passa a editar a azul
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); bus.emit('atributos', state.rascunho[0].id, { nome: 'Outra mudança' }); });
        await page.click('.camada-item[data-camada]:has-text("azul") .queue-item-name');
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.pergunta-dialog[open]');
        await page.click('.pergunta-dialog[open] .br-button:not(.primary):not(.close)');   // Descartar alterações
        await page.waitForFunction(() => document.querySelector('.camada-em-edicao') && /azul/.test(document.querySelector('.camada-em-edicao').innerText));
        e = await estado();
        afirmar.ok(e.editando === 'azul' && e.rascunho[0] === 'Azul 1', 'Editar na azul: a amarela sai da edição e a azul entra: ' + JSON.stringify(e));
        afirmar.ok(await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas.find(c => c.nome === 'amarela').feicoes[0].properties.nome === 'Amarela 1'), 'a mudança descartada não ficou na amarela');
        afirmar.igual(erros, [], 'sem erros no console');
        await page.close();
    },
};

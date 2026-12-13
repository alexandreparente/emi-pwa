/* Copiar e colar feição (Chromium): o menu de contexto tem Copiar feição, que guarda só a geometria; Colar feição (caixa de
 * ferramentas, na edição) fica inativo sem cópia; colar numa camada de outro tipo é recusado, com aviso, sem mudar o
 * desenho; numa camada do mesmo tipo, a geometria entra como feição nova, sem os atributos, e fica selecionada; as opções
 * de feição do menu valem só para a camada selecionada (noutra, só Copiar coordenada daqui). */
const { afirmar, ligarSelecionar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quadrado = (x, y, d) => ({ type: 'Polygon', coordinates: [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]] });
const arquivo = (nome, features) => ({ name: nome, mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features })) });

module.exports = {
    nome: 'Copiar feição (menu de contexto, só a geometria, a da camada de cima) e Colar feição na edição (inativo sem cópia, outro tipo recusado)',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        await page.route(/tile\.openstreetmap\.org/, r => r.abort());
        const estado = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return { copiada: state.feicaoCopiada, rascunho: state.rascunho.map(f => ({ g: f.geometry, nome: f.properties.nome, municipio: f.properties.municipio })),
                atual: state.feicaoAtual && state.feicaoAtual.chave, ids: state.rascunho.map(f => f.id), colarInativo: document.getElementById('ferr-colar').disabled };
        });
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);

        // embaixo, um quadrado grande (fundo); por cima, um pequeno dentro dele (lote), e uma camada de linhas
        await page.setInputFiles('#camadas-arquivo', arquivo('fundo.geojson', [{ type: 'Feature', properties: { nome: 'Fundo' }, geometry: quadrado(-47.91, -15.81, 0.02) }]));
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.setInputFiles('#camadas-arquivo', arquivo('lote.geojson', [{ type: 'Feature', properties: { nome: 'Lote 7', municipio: 'Santos' }, geometry: quadrado(-47.902, -15.802, 0.004) }]));
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 2);
        await page.setInputFiles('#camadas-arquivo', arquivo('ruas.geojson', [{ type: 'Feature', properties: { nome: 'Rua' }, geometry: { type: 'LineString', coordinates: [[-47.95, -15.85], [-47.94, -15.84]] } }]));
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 3);
        await page.click('.camada-item:has-text("lote") [title="Enquadrar"]');
        await page.waitForTimeout(500);
        afirmar.igual((await estado()).copiada, null, 'sem cópia no começo');

        // caixa de ferramentas: Criar camada da seleção (grupo Ferramentas), com a feição selecionada da camada selecionada
        afirmar.ok(await page.isHidden('#ferr-copiar') && await page.isHidden('#ferr-colar'), 'fora da edição, Copiar e Colar feição não aparecem');
        await page.click('#ferr-ferramentas');
        const criarInativo = () => page.isDisabled('#ferr-camada-selecao');
        await page.click('.camada-item:has-text("lote") .queue-item-name');
        afirmar.ok(await criarInativo(), 'sem feição selecionada: Criar camada da seleção inativo');
        const meio = await page.evaluate(() => { const m = document.getElementById('mapa').getBoundingClientRect(); return [m.x + m.width / 2, m.y + m.height / 2]; });
        await ligarSelecionar(page);
        await page.mouse.click(...meio);
        await page.waitForTimeout(300);
        afirmar.ok(!(await criarInativo()), 'com a feição do lote selecionada: ativo');
        await page.click('#ferr-camada-selecao');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 4);
        afirmar.ok(await page.evaluate(() => [...document.querySelectorAll('.camada-item[data-camada]')].some(e => /lote \(seleção\)/.test(e.innerText))), 'Criar camada da seleção (caixa): "lote (seleção)"');
        await page.click('#ferr-ferramentas');   // fecha o grupo

        // na edição, Copiar feição (logo abaixo de Salvar) copia a feição selecionada no desenho
        await page.click('.camada-item:has-text("lote"):not(:has-text("seleção")) .queue-item-name');
        await page.click('#ferr-editar');
        await page.waitForSelector('.camada-em-edicao');
        const v = await page.evaluate(() => [...document.querySelectorAll('.caixa-ferramentas .botao-ferramenta')].filter(b => b.checkVisibility({ visibilityProperty: true })).map(b => b.id));
        afirmar.igual(v.slice(v.indexOf('ferr-salvar'), v.indexOf('ferr-salvar') + 5), ['ferr-salvar', 'ferr-copiar', 'ferr-colar', 'ferr-desfazer', 'ferr-refazer'], 'na edição: Salvar, Copiar, Colar, Desfazer e Refazer');
        await ligarSelecionar(page);
        await page.mouse.click(...meio);
        await page.waitForTimeout(300);
        afirmar.ok(!(await page.isDisabled('#ferr-copiar')), 'com a feição selecionada no desenho: Copiar ativo');
        await page.click('#ferr-copiar');
        afirmar.igual((await estado()).copiada.coordinates[0][0], [-47.902, -15.802], 'Copiar feição (caixa): a geometria do lote');
        await page.click('#ferr-editar');   // sem mudança: sai sem perguntar
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); state.feicaoCopiada = null; bus.emit('feicao-copiada', null); });
        if (await page.isVisible('#ferr-selecionar.ativa')) await page.click('#ferr-selecionar');   // volta a só mover o mapa

        // com outra camada selecionada (ruas), o menu sobre o lote só tem Copiar coordenada daqui
        const centro = await page.evaluate(() => { const m = document.getElementById('mapa').getBoundingClientRect(); return { x: m.x + m.width / 2, y: m.y + m.height / 2 }; });
        const menu = async () => {
            await page.mouse.click(centro.x, centro.y, { button: 'right' });
            await page.waitForSelector('.menu-contexto:not([hidden])');
            return page.evaluate(() => [...document.querySelectorAll('.menu-contexto .br-item')].map(b => b.textContent.trim()));
        };
        await page.click('.camada-item:has-text("ruas") .queue-item-name');
        afirmar.igual(await menu(), ['Copiar coordenada daqui'], 'feição de camada não selecionada: só Copiar coordenada daqui');
        await page.keyboard.press('Escape');
        await page.mouse.click(5, 5);

        // Copiar feição no centro do lote (sobre o fundo), com o lote selecionado: vale a do lote, só a geometria
        await page.click('.camada-item:has-text("lote"):not(:has-text("seleção")) .queue-item-name');
        await page.mouse.click(centro.x, centro.y, { button: 'right' });
        await page.waitForSelector('.menu-contexto:not([hidden])');
        const itens = await page.evaluate(() => [...document.querySelectorAll('.menu-contexto .br-item')].map(b => b.textContent.trim()));
        afirmar.ok(itens.includes('Copiar feição'), 'menu de contexto com Copiar feição: ' + itens.join(' | '));
        await page.click('.menu-contexto .br-item:has-text("Copiar feição")');
        let e = await estado();
        afirmar.igual(e.copiada && e.copiada.coordinates[0][0], [-47.902, -15.802], 'copiada a do lote (camada selecionada), não a do fundo');
        afirmar.ok(/Feição copiada \(polígono\)/.test(await toast()), 'aviso da cópia: ' + await toast());

        // na camada de linhas: Colar ativo, mas recusado, sem mudar o desenho
        await page.click('.camada-item:has-text("ruas") .queue-item-name');
        await page.click('#ferr-editar');
        await page.waitForFunction(async () => !!(await import('./js/nucleo/aplicativo-estado.js')).state.editando);
        e = await estado();
        afirmar.ok(!e.colarInativo && e.rascunho.length === 1, 'em edição, com cópia: Colar ativo');
        await page.click('#ferr-colar');
        afirmar.ok(/não aceita polígono/.test(await toast()) && (await estado()).rascunho.length === 1, 'outro tipo: recusado, com aviso: ' + await toast());
        await page.click('#ferr-editar');
        await page.waitForFunction(async () => !(await import('./js/nucleo/aplicativo-estado.js')).state.editando);
        afirmar.ok(await page.isDisabled('#ferr-colar'), 'fora da edição: Colar inativo');

        // na camada nova de polígonos: entra como feição nova, só a geometria, e fica selecionada
        if (!(await page.isVisible('#ferr-nova'))) await page.click('#ferr-adicionar');   // Adicionar camada > Nova camada
        await page.click('#ferr-nova');
        await page.fill('#camada-nova-nome', 'Copiados');
        await page.click('#camada-nova-ok');
        await page.waitForFunction(async () => !!(await import('./js/nucleo/aplicativo-estado.js')).state.editando);
        await page.click('#ferr-colar');
        await page.waitForTimeout(200);
        e = await estado();
        afirmar.ok(e.rascunho.length === 1 && JSON.stringify(e.rascunho[0].g.coordinates) === JSON.stringify(quadrado(-47.902, -15.802, 0.004).coordinates), 'colada a geometria: ' + JSON.stringify(e.rascunho));
        afirmar.ok(e.rascunho[0].nome === '' && e.rascunho[0].municipio === undefined, 'sem os atributos da original');
        afirmar.igual(e.atual, e.ids[0], 'a colada fica selecionada');
        afirmar.ok(/colada em "Copiados"/.test(await toast()), 'aviso da colagem');
        await page.click('#ferr-colar');
        afirmar.igual((await estado()).rascunho.length, 2, 'a cópia continua: colar de novo põe outra');
        afirmar.semErros(erros);
    },
};

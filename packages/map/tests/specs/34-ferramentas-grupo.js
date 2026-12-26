/* Barras de ferramentas (Chromium): Principal, Edição, Geo e Rótulos, uma por vez, abaixo do botão que abre o painel com as quatro.
 * O painel tem uma coluna por barra (ícone, nome e os botões dela), na largura das colunas; o botão vira seta e o recolhe;
 * escolher uma coluna mostra a barra; o X a oculta. Começar a edição mostra a de Edição, e trocar de barra não termina a edição. */
const { afirmar, barra } = require('../lib');
const { abrirMapa } = require('./01-carga');

const LOTE = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { nome: 'Lote' }, geometry: { type: 'Polygon', coordinates: [[[-47.9, -15.8], [-47.89, -15.8], [-47.89, -15.79], [-47.9, -15.79], [-47.9, -15.8]]] } }] });
const BARRAS = {
    principal: ['selecionar', '-', 'nova', 'abrir', '-', 'trilha'],
    edicao: ['selecionar', '-', 'editar', 'salvar', 'copiar', 'colar', 'desfazer', 'refazer', 'poligono', 'dividir', 'unir', 'separar', 'sobrepostas', 'vertice', 'excluir'],
    geo: ['selecionar', '-', 'camada-selecao', 'centroide', 'buffer', 'duplicar', 'mesclar-camadas', 'caixa'],
    rotulos: ['rotulos', 'medidas'],
};

module.exports = {
    nome: 'Barras de ferramentas: uma por vez, escolhida no painel; ocultar; a edição continua ao trocar de barra',
    async run(ctx) {
        for (const [largura, altura] of [[1400, 850], [390, 800]]) {
            const tela = `${largura}×${altura}: `;
            const { page, erros } = await abrirMapa(ctx, largura, altura);
            const vistos = () => page.evaluate(() => [...document.querySelectorAll('#caixa-rolagem .botao-ferramenta, #caixa-rolagem .ferramenta-sep')].filter(b => b.checkVisibility({ visibilityProperty: true })).map(b => (b.id ? b.id.replace('ferr-', '') : '-')));
            const visivel = (s) => page.isVisible(s);
            const estado = () => page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); return { editando: !!state.editando, ferramenta: state.ferramenta }; });
            const icone = () => page.evaluate(() => document.querySelector('#ferramentas-alternar .icone').className);
            const expandido = () => page.getAttribute('#ferramentas-alternar', 'aria-expanded');

            afirmar.igual(await vistos(), BARRAS.principal, tela + 'ao abrir, a barra Principal');
            afirmar.ok(/toolbox/.test(await icone()) && await expandido() === 'false' && !(await visivel('.ferramentas-painel')), tela + 'painel recolhido, botão com a caixa de ferramentas');

            // o painel: só até a última coluna, com o ícone, o nome e os botões de cada barra
            await page.click('#ferramentas-alternar');
            const p = await page.evaluate(() => {
                const r = (e) => e.getBoundingClientRect(), painel = r(document.querySelector('.ferramentas-painel')), mapa = r(document.getElementById('mapa')), colunas = [...document.querySelectorAll('.ferramentas-coluna')], ultima = r(colunas.at(-1));
                return { direita: Math.abs(painel.right - mapa.right) < 1, sobra: painel.right - ultima.right, livre: painel.left - mapa.left, nomes: colunas.map(c => c.querySelector('.ferramentas-coluna-nome').textContent),
                    itens: colunas.map(c => c.querySelectorAll('.ferramentas-coluna-item').length), cabe: colunas.every(c => r(c).left >= painel.left && r(c).right <= painel.right),
                    larguras: colunas.map(c => r(c.querySelector('.ferramentas-coluna-itens')).width) };
            });
            afirmar.ok(p.direita && p.sobra < 16 && p.livre > 60 && p.cabe, tela + 'painel à direita, só até a última barra: ' + JSON.stringify(p));
            afirmar.igual(p.nomes, ['Principal', 'Edição', 'Geo', 'Rótulos'], tela + 'as quatro barras');
            afirmar.igual(p.itens, Object.values(BARRAS).map(b => b.filter(x => x !== '-').length), tela + 'cada coluna com os botões da barra dela');
            afirmar.ok(/arrow-right/.test(await icone()) && await expandido() === 'true' && !(await visivel('#caixa-ferramentas')), tela + 'aberto: o botão vira seta, e a barra dá lugar ao painel');

            // segundo clique no botão, Esc e o véu recolhem sem trocar a barra
            await page.click('#ferramentas-alternar');
            afirmar.igual(await vistos(), BARRAS.principal, tela + 'o segundo clique recolhe e mostra a barra');
            await page.click('#ferramentas-alternar');
            await page.keyboard.press('Escape');
            afirmar.ok(!(await visivel('.ferramentas-painel')) && await visivel('#ferr-nova'), tela + 'Esc recolhe');
            await page.click('#ferramentas-alternar');
            await page.click('#ferramentas-veu', { position: { x: 20, y: altura / 2 } });
            afirmar.ok(!(await visivel('.ferramentas-painel')) && await visivel('#ferr-nova'), tela + 'tocar fora do painel recolhe');

            // cada barra, com a largura do botão, abaixo dele, e o divisor sem tocar nas bordas
            for (const nome of ['edicao', 'geo', 'rotulos', 'principal']) {
                await barra(page, nome);
                afirmar.igual(await vistos(), BARRAS[nome], tela + 'barra ' + nome);
                const g = await page.evaluate(() => {
                    const r = (s) => document.querySelector(s).getBoundingClientRect(), b = r('#ferramentas-alternar'), c = r('#caixa-ferramentas'), s = r('#caixa-ferramentas > .ferramenta-sep'), x = r('#ferr-ocultar'), z = r('.mapa-flutuante'), m = r('#mapa');
                    return { largura: Math.abs(b.width - c.width) < 1 && Math.abs(b.left - c.left) < 1, igualPesquisa: Math.abs(b.height - r('#pesquisa').height) < 1 && Math.abs(b.top - r('#pesquisa').top) < 1, abaixo: c.top > b.bottom, divisor: s.left > c.left + 1 && s.right < c.right - 1 && Math.abs(s.width - x.width) < 1,
                        xNoFim: x.bottom <= c.bottom && x.top > s.top, zoom: Math.abs((z.left + z.right) / 2 - (m.left + m.right) / 2) < 1 && m.bottom - z.bottom === 24 };
                });
                afirmar.igual(g, { largura: true, igualPesquisa: true, abaixo: true, divisor: true, xNoFim: true, zoom: true }, tela + 'posição e dimensões, barra ' + nome);
            }

            // o X oculta a barra; abrir e recolher o painel a traz de volta
            await barra(page, 'geo');
            await page.click('#ferr-ocultar');
            afirmar.ok(!(await visivel('#caixa-ferramentas')) && await visivel('#ferramentas-alternar'), tela + 'o X oculta a barra, e o botão do painel fica');
            await page.click('#ferramentas-alternar');
            await page.click('#ferramentas-alternar');
            afirmar.igual(await vistos(), BARRAS.geo, tela + 'recolher o painel traz de volta a última barra');

            // Nova camada e Abrir camada
            await barra(page, 'principal');
            const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ferr-abrir')]);
            afirmar.ok(seletor.isMultiple(), tela + 'Abrir camada abre a escolha de arquivos (vários de uma vez)');
            await page.click('#ferr-nova');
            await page.waitForSelector('#camada-nova-dialog[open]');
            await page.click('#camada-nova-dialog .br-button.secondary');

            // edição: Editar fica na barra de Edição; Selecionar segue ligado ao trocar de barra
            await page.setInputFiles('#camadas-arquivo', { name: 'lote.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(LOTE) });
            await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
            await page.evaluate(() => document.querySelector('.camada-item[data-camada] .queue-item-name').click());
            await page.click('#ferr-selecionar');
            await barra(page, 'edicao');
            afirmar.ok(!(await estado()).editando && (await estado()).ferramenta === 'selecionar' && await page.isDisabled('#ferr-poligono'), tela + 'escolher Edição não começa a edição: as ferramentas esperam Editar');
            await page.click('#ferr-editar');
            await page.waitForSelector('.camada-em-edicao', { state: 'attached' });
            await page.click('#ferr-poligono');
            await barra(page, 'geo');
            afirmar.igual(await estado(), { editando: true, ferramenta: 'selecionar' }, tela + 'outra barra: a edição continua, e o desenho volta a Selecionar');
            await barra(page, 'edicao');
            afirmar.ok((await estado()).editando && await page.getAttribute('#ferr-editar', 'aria-pressed') === 'true', tela + 'de volta à Edição, ainda em edição');
            await page.click('#ferr-editar');
            await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));

            // começar a edição por outro caminho (menu, Nova camada) mostra a barra de Edição, mesmo oculta
            await barra(page, 'rotulos');
            await page.click('#ferr-ocultar');
            await page.evaluate(async () => { const { bus, state } = await import('./js/nucleo/aplicativo-estado.js'); bus.emit('pedir-edicao', state.camadas[0].id); });
            await page.waitForSelector('.camada-em-edicao', { state: 'attached' });
            afirmar.ok(await visivel('#ferr-salvar') && await visivel('#ferr-poligono'), tela + 'começar a edição mostra a barra de Edição');

            // a barra lateral e o painel não ficam abertos juntos (tela pequena)
            if (largura < 992) {
                await page.click('.painel-alternar');
                await page.evaluate(() => document.getElementById('ferramentas-alternar').click());
                afirmar.ok(await visivel('.ferramentas-painel') && !(await visivel('.sidebar')), tela + 'abrir o painel recolhe a barra lateral');
                await page.click('.painel-alternar');
                afirmar.ok(!(await visivel('.ferramentas-painel')) && await visivel('.sidebar'), tela + 'e o contrário');
                await page.click('.painel-alternar');
            }

            // desliza (sem movimento reduzido)
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            const x = () => page.evaluate(() => document.querySelector('.ferramentas-painel').getBoundingClientRect().left);
            await page.waitForTimeout(300);
            const x0 = await x();
            await page.click('#ferramentas-alternar');
            await page.waitForTimeout(60);
            const meio = await x();
            await page.waitForTimeout(400);
            const fim = await x();
            await page.click('.ferramentas-coluna[data-barra="geo"]');
            await page.click('#ferr-selecionar');
            afirmar.igual(await page.evaluate(() => { const a = document.querySelector('.mapa-area'); a.scrollLeft = 50; return a.scrollLeft; }), 0, tela + 'o painel recolhido não faz a área do mapa rolar');
            afirmar.ok(meio <= x0 && meio > fim && fim < x0, `${tela}o painel desliza da direita: ${x0} → ${meio} → ${fim}`);
            afirmar.igual(erros, [], tela + 'sem erros no console');
            await page.close();
        }
    },
};

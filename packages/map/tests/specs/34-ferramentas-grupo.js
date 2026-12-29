/* Barra de ferramentas (Chromium): Selecionar, os grupos Principal, Edição, Geo e Rótulos, que abrem e fecham no lugar, um de cada
 * vez, e Gravar trilha, fora dos grupos e por último. Começar a edição abre o grupo Edição; fechá-lo não a termina. */
const { afirmar, grupo } = require('../lib');
const { abrirMapa } = require('./01-carga');

const LOTE = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { nome: 'Lote' }, geometry: { type: 'Polygon', coordinates: [[[-47.9, -15.8], [-47.89, -15.8], [-47.89, -15.79], [-47.9, -15.79], [-47.9, -15.8]]] } }] });
const GRUPOS = {
    principal: ['nova', 'abrir'],
    edicao: ['editar', 'copiar', 'colar', 'desfazer', 'refazer', 'poligono', 'dividir', 'unir', 'separar', 'sobrepostas', 'vertice', 'excluir'],
    geo: ['camada-selecao', 'centroide', 'buffer', 'duplicar', 'mesclar-camadas', 'caixa'],
    rotulos: ['rotulos', 'medidas'],
};
/** O que a barra mostra com o grupo dado aberto (null: todos fechados) */
const barraCom = (aberto) => ['selecionar', '-', ...Object.keys(GRUPOS).flatMap(g => ['abre-' + g, ...(g === aberto ? GRUPOS[g] : [])]), '-', 'trilha'];

module.exports = {
    nome: 'Barra de ferramentas: grupos que abrem e fecham no lugar, um de cada vez; Gravar trilha por último; a edição continua com o grupo fechado',
    async run(ctx) {
        for (const [largura, altura] of [[1400, 850], [390, 800]]) {
            const tela = `${largura}×${altura}: `;
            const { page, erros } = await abrirMapa(ctx, largura, altura);
            const vistos = () => page.evaluate(() => [...document.querySelectorAll('#caixa-rolagem .botao-ferramenta, #caixa-rolagem .ferramenta-sep')].filter(b => b.checkVisibility({ visibilityProperty: true })).map(b => (b.id ? b.id.replace('ferr-', '') : '-')));
            const estado = () => page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); return { editando: !!state.editando, ferramenta: state.ferramenta }; });
            const abridor = (g) => page.evaluate((n) => { const b = document.getElementById('abre-' + n); return { aberto: b.getAttribute('aria-expanded') === 'true', destaque: b.matches('.botao-editar.ativa'), nome: b.getAttribute('aria-label') }; }, g);
            const inteiro = (id) => page.evaluate((i) => { const b = document.getElementById(i).getBoundingClientRect(), c = document.getElementById('caixa-rolagem').getBoundingClientRect(); return b.top >= c.top - 1 && b.bottom <= c.bottom + 1; }, id);

            afirmar.igual(await vistos(), barraCom(null), tela + 'ao abrir, todos os grupos fechados e Gravar trilha por último');
            afirmar.ok(await page.evaluate(() => document.querySelector('#abre-geo .icone').classList.contains('icone-toolbox')), tela + 'grupo Geo com a caixa de ferramentas');

            afirmar.ok(await page.evaluate(() => getComputedStyle(document.querySelector('#abre-edicao .icone')).maskImage.includes('compass-drafting.svg')), tela + 'grupo Edição com o compasso');

            // cada grupo abre abaixo do botão dele e fecha o anterior; a barra cabe na tela, com 40 px e botões de 32 px
            for (const nome of ['edicao', 'geo', 'rotulos', 'principal']) {
                await page.click('#abre-' + nome);
                afirmar.igual(await vistos(), barraCom(nome), tela + 'grupo ' + nome);
                const g = await page.evaluate((n) => {
                    const r = (s) => document.querySelector(s).getBoundingClientRect(), c = r('#caixa-ferramentas'), m = r('#mapa'), b = r('#abre-' + n), d = r('#grupo-' + n), s = r('#caixa-rolagem > .ferramenta-sep'), l = document.getElementById('caixa-rolagem');
                    return { barra: c.width, lados: [...document.querySelectorAll(`#grupo-${n} .botao-ferramenta:not([hidden])`)].every(x => x.getBoundingClientRect().width === 32 && x.getBoundingClientRect().height === 32), abaixo: d.top >= b.bottom,
                        divisor: s.left > c.left + 1 && s.right < c.right - 1, dentro: c.bottom <= m.bottom - 14, cabe: l.scrollHeight <= l.clientHeight };
                }, nome);
                afirmar.igual(g, { barra: 40, lados: true, abaixo: true, divisor: true, dentro: true, cabe: true }, tela + 'posição e dimensões, grupo ' + nome);
            }
            await page.click('#abre-principal');
            afirmar.igual(await vistos(), barraCom(null), tela + 'tocar de novo fecha o grupo');

            // tela baixa: a barra rola até o grupo aberto
            await page.setViewportSize({ width: largura, height: 420 });
            await page.click('#abre-rotulos');
            await page.waitForTimeout(100);
            afirmar.ok(await inteiro('abre-rotulos') && await inteiro('ferr-medidas'), tela + 'sem altura, a barra rola até o grupo aberto');
            await page.click('#abre-rotulos');
            await page.setViewportSize({ width: largura, height: altura });

            // Nova camada e Abrir camada
            await grupo(page, 'principal');
            const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ferr-abrir')]);
            afirmar.ok(seletor.isMultiple(), tela + 'Abrir camada abre a escolha de arquivos (vários de uma vez)');
            await page.click('#ferr-nova');
            await page.waitForSelector('#camada-nova-dialog[open]');
            await page.click('#camada-nova-dialog .br-button.secondary');

            // edição: abrir o grupo não a começa; fechar o grupo, ou abrir outro, não a termina
            await page.setInputFiles('#camadas-arquivo', { name: 'lote.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(LOTE) });
            await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
            await page.evaluate(() => document.querySelector('.camada-item[data-camada] .queue-item-name').click());
            await page.click('#ferr-selecionar');
            await grupo(page, 'edicao');
            afirmar.ok(!(await estado()).editando && (await estado()).ferramenta === 'selecionar' && await page.isDisabled('#ferr-poligono'), tela + 'abrir Edição não começa a edição: as ferramentas esperam Editar');
            await page.click('#ferr-editar');
            await page.waitForSelector('.camada-em-edicao', { state: 'attached' });
            afirmar.igual(await abridor('edicao'), { aberto: true, destaque: false, nome: 'Grupo Edição' }, tela + 'em edição, com o grupo aberto: o destaque é o do Editar');
            for (const [como, tocar] of [['outro grupo', 'geo'], ['fechar o grupo', 'edicao']]) {
                await page.click('#ferr-poligono');
                await page.click('#abre-' + tocar);
                afirmar.igual(await estado(), { editando: true, ferramenta: 'selecionar' }, `${tela}${como}: a edição continua, e o desenho volta a Selecionar`);
                afirmar.igual(await abridor('edicao'), { aberto: false, destaque: true, nome: 'Grupo Edição, camada em edição' }, `${tela}${como}: o botão do grupo Edição fica destacado`);
                await grupo(page, 'edicao');
            }
            afirmar.ok((await estado()).editando && await page.getAttribute('#ferr-editar', 'aria-pressed') === 'true', tela + 'de volta à Edição, ainda em edição');
            await page.click('#ferr-editar');
            await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
            await page.click('#abre-edicao');
            afirmar.igual(await abridor('edicao'), { aberto: false, destaque: false, nome: 'Grupo Edição' }, tela + 'terminada a edição, sem o destaque');

            // começar a edição por outro caminho (menu, Nova camada) abre o grupo Edição
            await grupo(page, 'rotulos');
            await page.evaluate(async () => { const { bus, state } = await import('./js/nucleo/aplicativo-estado.js'); bus.emit('pedir-edicao', state.camadas[0].id); });
            await page.waitForSelector('.camada-em-edicao', { state: 'attached' });
            afirmar.igual(await vistos(), barraCom('edicao'), tela + 'começar a edição abre o grupo Edição');
            await page.click('#ferr-editar');
            await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
            await page.click('#abre-edicao');

            // desliza (sem movimento reduzido), empurrando os de baixo, numa área rebaixada
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            const medir = () => page.evaluate(() => [document.getElementById('grupo-geo').getBoundingClientRect().height, document.getElementById('ferr-trilha').getBoundingClientRect().y]);
            const [h0, y0] = await medir();
            await page.click('#abre-geo');
            await page.waitForTimeout(80);
            const [hMeio, yMeio] = await medir();
            await page.waitForTimeout(400);
            const [hFim, yFim] = await medir();
            afirmar.ok(h0 === 0 && hMeio > 0 && hMeio < hFim && yMeio > y0 && yMeio < yFim, `${tela}abre deslizando e empurra os de baixo: altura ${h0} → ${hMeio} → ${hFim}, Gravar trilha ${y0} → ${yMeio} → ${yFim}`);
            const estilo = await page.evaluate(() => { const g = getComputedStyle(document.getElementById('grupo-geo')), c = getComputedStyle(document.getElementById('caixa-ferramentas')); return { fundo: g.backgroundColor, caixa: c.backgroundColor, sombra: g.boxShadow }; });
            afirmar.ok(estilo.fundo !== estilo.caixa && /inset/.test(estilo.sombra), tela + 'área do grupo rebaixada: ' + JSON.stringify(estilo));
            await page.click('#abre-geo');
            await page.waitForTimeout(480);
            const [hFechado, yFechado] = await medir();
            afirmar.ok(hFechado === 0 && Math.abs(yFechado - y0) < 1, tela + 'fecha, e Gravar trilha volta ao lugar');
            afirmar.igual(await vistos(), barraCom(null), tela + 'fechado, o grupo fica fora do Tab');
            afirmar.igual(erros, [], tela + 'sem erros no console');
            await page.close();
        }
    },
};

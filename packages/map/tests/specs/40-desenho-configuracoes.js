/* Configurações > Desenho (Chromium): a aba fica depois de Rótulos; Habilitar aderência (ligada por padrão) faz o ponto
 * traçado perto do vértice de outra feição cair nele; desligada, o ponto fica onde foi tocado; a distância de toque (40 px
 * por padrão) diz até onde a aderência alcança, e vale ao abrir o app de novo; a cor da feição em edição (laranja por
 * padrão) muda na hora; a da feição selecionada (vermelho por padrão) também muda na hora;
 * Restaurar padrões volta às opções iniciais. */
const { afirmar, mapaPronto, tocarFerramenta } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quadrado = { type: 'Feature', properties: { nome: 'Q' }, geometry: { type: 'Polygon', coordinates: [[[-47.95, -15.85], [-47.85, -15.85], [-47.85, -15.75], [-47.95, -15.75], [-47.95, -15.85]]] } };

module.exports = {
    nome: 'Configurações > Desenho: Habilitar aderência, distância de toque e cor da feição em edição',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const desenho = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.preferencias.desenho);
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        const abas = await page.$$eval('#settings-dialog [id^="settings-tab-"]', ts => ts.map(t => t.textContent.trim()));
        afirmar.igual(abas.slice(3, 5), ['Rótulos', 'Desenho'], 'aba Desenho depois de Rótulos');
        await page.click('#settings-tab-desenho');
        afirmar.ok(await page.isChecked('#des-aderencia') && (await desenho()).aderencia === true, 'Habilitar aderência ligada por padrão');
        afirmar.ok(await page.inputValue('#des-distancia') === '40' && (await desenho()).distancia === 40, 'distância de toque de 40 px por padrão');
        await page.click('#settings-close');

        await page.setInputFiles('#camadas-arquivo', { name: 'q.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [quadrado] })) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.waitForTimeout(500);
        const caixa = () => page.evaluate(() => { const b = __formas('camada-')[0].getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
        let r = await caixa();
        await page.click('.camada-item[data-camada] .queue-item-name');
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.camada-em-edicao');
        // um triângulo à esquerda do quadrado, com o primeiro ponto a 15 px do vértice de baixo à esquerda (-47.95, -15.85)
        const tracar = async () => {
            const p1 = [r.x - 12, r.y + r.h + 9], p2 = [r.x - 120, r.y + r.h + 40], p3 = [r.x - 120, r.y + r.h - 80];
            await page.click('#ferr-poligono');
            for (const p of [p1, p2, p3]) { await page.mouse.click(...p); await page.waitForTimeout(120); }
            await page.mouse.click(...p1);   // fecha no primeiro ponto
            await page.waitForTimeout(300);
            return page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); const f = state.rascunho[state.rascunho.length - 1]; return f.geometry.coordinates[0][0]; });
        };
        const com = await tracar();
        afirmar.ok(mesmoPonto(com, [-47.95, -15.85]), 'com aderência, o ponto cai no vértice do quadrado: ' + JSON.stringify(com));

        // cor da feição em edição: muda na hora (o desenho redesenha)
        const cores = () => page.evaluate(() => [...new Set([...__formas()].map(p => (p.getAttribute('stroke') || '').toLowerCase()))]);
        afirmar.ok((await cores()).includes('#ff7a00'), 'em edição, laranja por padrão: ' + (await cores()).join());
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('#settings-tab-desenho');
        afirmar.igual(await page.inputValue('#des-cor'), '#ff7a00', 'campo da cor com o laranja');
        await page.evaluate(() => { const c = document.getElementById('des-cor'); c.value = '#0000ff'; c.dispatchEvent(new Event('input')); });
        await page.waitForTimeout(200);
        let cs = await cores();
        afirmar.ok(cs.includes('#0000ff') && !cs.includes('#ff7a00') && (await desenho()).cor === '#0000ff', 'a cor nova vale na hora: ' + cs.join());
        afirmar.ok(!(await page.$('#des-cor-padrao')), 'sem o botão Cor padrão');
        await page.evaluate(() => { const c = document.getElementById('des-cor'); c.value = '#ff7a00'; c.dispatchEvent(new Event('input')); });
        await page.waitForTimeout(200);
        cs = await cores();
        afirmar.ok(cs.includes('#ff7a00') && !cs.includes('#0000ff'), 'de volta ao laranja: ' + cs.join());
        await page.click('#settings-close');
        // cor da feição selecionada: vermelho por padrão; a nova vale na hora
        await page.evaluate(async () => { const { definirFerramenta } = await import('./js/nucleo/aplicativo-estado.js'); definirFerramenta('selecionar'); });
        await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);   // seleciona o quadrado
        await page.waitForTimeout(200);
        afirmar.ok((await cores()).includes('#e52207'), 'a selecionada em vermelho por padrão: ' + (await cores()).join());
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('#settings-tab-desenho');
        afirmar.igual(await page.inputValue('#des-cor-selecao'), '#e52207', 'campo da cor da selecionada com o vermelho');
        await page.evaluate(() => { const c = document.getElementById('des-cor-selecao'); c.value = '#00ff00'; c.dispatchEvent(new Event('input')); });
        await page.waitForTimeout(200);
        cs = await cores();
        afirmar.ok(cs.includes('#00ff00') && !cs.includes('#e52207') && (await desenho()).corSelecao === '#00ff00', 'a cor nova da selecionada vale na hora: ' + cs.join());
        await page.evaluate(() => { const c = document.getElementById('des-cor-selecao'); c.value = '#e52207'; c.dispatchEvent(new Event('input')); });
        await page.click('#settings-close');

        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('#settings-tab-desenho');
        await page.click('label[for="des-aderencia"]');
        await page.click('#settings-close');
        afirmar.igual((await desenho()).aderencia, false, 'aderência desligada nas preferências');
        const sem = await tracar();
        afirmar.ok(!mesmoPonto(sem, [-47.95, -15.85]), 'sem aderência, o ponto fica onde foi tocado: ' + JSON.stringify(sem));

        // aderência de novo, com a distância de toque de 10 px: ao abrir o app de novo, o ponto a 15 px não adere
        await tocarFerramenta(page, 'editar');   // sai da edição (pergunta se salva)
        await page.waitForSelector('.pergunta-dialog[open]');
        await page.click('.pergunta-dialog[open] .br-button:has-text("Descartar alterações")');
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('#settings-tab-desenho');
        await page.click('label[for="des-aderencia"]');
        await page.evaluate(() => { const s = document.getElementById('des-distancia'); s.value = '10'; s.dispatchEvent(new Event('change')); });
        await page.click('#settings-close');
        afirmar.igual(await desenho(), { aderencia: true, distancia: 10, cor: '#ff7a00', corSelecao: '#e52207', aderenciaGps: false }, 'aderência ligada e distância de 10 px nas preferências');
        await page.waitForTimeout(300);
        await page.reload();
        await mapaPronto(page);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.waitForTimeout(500);
        afirmar.igual(await desenho(), { aderencia: true, distancia: 10, cor: '#ff7a00', corSelecao: '#e52207', aderenciaGps: false }, 'guardadas ao abrir de novo');
        r = await caixa();   // o vértice no lugar em que o mapa abriu
        await page.click('.camada-item[data-camada] .queue-item-name');
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.camada-em-edicao');
        const longe = await tracar();
        afirmar.ok(!mesmoPonto(longe, [-47.95, -15.85]), 'com 10 px, o ponto a 15 px não adere: ' + JSON.stringify(longe));

        // Restaurar padrões: aderência ligada, 40 px e as cores de início
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('#settings-tab-desenho');
        await page.click('label[for="des-aderencia"]');
        await page.evaluate(() => { const c = document.getElementById('des-cor'); c.value = '#123456'; c.dispatchEvent(new Event('input')); });
        afirmar.igual(await desenho(), { aderencia: false, distancia: 10, cor: '#123456', corSelecao: '#e52207', aderenciaGps: false }, 'opções mudadas antes de restaurar');
        await page.click('#des-restaurar');
        afirmar.igual(await desenho(), { aderencia: true, distancia: 40, cor: '#ff7a00', corSelecao: '#e52207', aderenciaGps: false }, 'Restaurar padrões');
        afirmar.ok(await page.isChecked('#des-aderencia') && await page.inputValue('#des-distancia') === '40' && await page.inputValue('#des-cor') === '#ff7a00' && await page.inputValue('#des-cor-selecao') === '#e52207', 'os campos mostram os padrões');
        await page.click('#settings-close');
        afirmar.igual(erros, [], 'sem erros no console');
        await page.close();
    },
};

/** Mesmo ponto (até a 9ª casa) */
function mesmoPonto(a, b) { return Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9; }

/* Edição pelo toque numa tela pequena (Chromium, 360 × 740, com o toque do protocolo do navegador): o toque seleciona o multipolígono
 * inteiro; mover um vértice de uma parte não muda a outra; arrastar o ponto do meio insere vértice, num só passo de desfazer; arrastar
 * o mapa sobre uma borda não muda a feição; o vértice arrastado adere ao do vizinho; o que faz as bordas se cruzarem volta para onde
 * estava; traçar um polígono, com o vértice que cruzaria recusado; o toque longo abre o menu
 * (como iPhone, em que o app conta o tempo do toque: o Safari não manda o evento contextmenu, e o toque simulado do Chromium também não). */
const { afirmar, mapaPronto } = require('../lib');

const poligono = (...p) => [[...p, p[0]]];
const DADOS = { type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { nome: 'Lote' }, geometry: { type: 'Polygon', coordinates: poligono([-47.896, -15.8], [-47.892, -15.8], [-47.892, -15.796], [-47.896, -15.796]) } },
    { type: 'Feature', properties: { nome: 'Gleba' }, geometry: { type: 'MultiPolygon', coordinates: [poligono([-47.9, -15.794], [-47.896, -15.794], [-47.896, -15.79], [-47.9, -15.79]), poligono([-47.895, -15.794], [-47.891, -15.794], [-47.891, -15.79], [-47.895, -15.79])] } },
] };

module.exports = {
    nome: 'Edição pelo toque em tela pequena: multipolígono, vértices, ponto do meio, aderência, cruzamento recusado, traçar, toque longo',
    async run(ctx) {
        const contexto = await ctx.browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, serviceWorkers: 'block',
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
        const page = await contexto.newPage(), erros = [];
        page.on('pageerror', e => erros.push(e.message));
        await page.route(/tile\.openstreetmap/, r => r.abort());
        await page.goto(ctx.url + '/app.html');
        await mapaPronto(page);
        const cdp = await contexto.newCDPSession(page);
        const quadro = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const px = ([lon, lat]) => page.evaluate(([x, y]) => window.__mapaTeste.tela(x, y), [lon, lat]);
        const dedo = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
        const tocarPx = async (p) => { await dedo('touchStart', p); await dedo('touchEnd'); await quadro(); };
        const tocar = async (c) => tocarPx(await px(c));
        const arrastarPx = async (a, b) => {
            await dedo('touchStart', a);
            for (let i = 1; i <= 8; i++) { await dedo('touchMove', [a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8]); await quadro(); }
            await dedo('touchEnd'); await quadro();
        };
        const geometrias = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.rascunho.map(f => f.geometry));
        const emitir = (...a) => page.evaluate(async (a) => (await import('./js/nucleo/aplicativo-estado.js')).bus.emit(...a), a);
        const ferramenta = (nome) => page.evaluate((n) => document.getElementById('ferr-' + n).click(), nome);
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);

        await page.setInputFiles('#camadas-arquivo', { name: 'lotes.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(DADOS)) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await emitir('pedir-edicao', await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas[0].id));
        await page.evaluate(() => window.__mapaTeste.setView([-15.796, -47.8955], 15));
        await quadro();
        const inicio = await geometrias();

        // vértices das não selecionadas: à vista de perto; de longe, sem espaço entre eles, não
        const circulos = () => page.evaluate(() => __formas('desenho').filter(p => p.apoio).length);
        afirmar.igual(await circulos(), 24, 'vértices e pontos do meio à vista: 4 e 4 do Lote, 8 e 8 da Gleba');
        await page.evaluate(() => window.__mapaTeste.setView([-15.796, -47.8955], 9));
        afirmar.igual(await circulos(), 0, 'de longe, sem os vértices');
        await page.evaluate(() => window.__mapaTeste.setView([-15.796, -47.8955], 15));
        await quadro();

        // multipolígono: um toque numa parte seleciona a feição inteira; mover um vértice de uma parte não muda a outra
        await tocar([-47.893, -15.792]);
        afirmar.ok(await page.evaluate(() => __formas('desenho').filter(p => p.selecionada && p.getAttribute('fill') === '#ffffff' && p.getAttribute('stroke') === '#ffff00').length === 8), 'os 8 vértices das duas partes à vista');
        const v = await px([-47.891, -15.79]);
        await arrastarPx(v, [v[0] + 20, v[1] - 20]);
        let g = await geometrias();
        afirmar.ok(g[1].coordinates[1][0].some(c => c[0] > -47.8905 && c[1] > -15.7895), 'vértice movido: ' + JSON.stringify(g[1]));
        afirmar.igual(g[1].coordinates[0], inicio[1].coordinates[0], 'a outra parte não muda');
        await ferramenta('desfazer');
        afirmar.igual(await geometrias(), inicio, 'Desfazer volta tudo');

        // ponto do meio: insere e move num só passo
        await tocar([-47.894, -15.798]);
        const meio = await px([-47.892, -15.798]);
        await arrastarPx(meio, [meio[0] + 25, meio[1]]);
        g = await geometrias();
        afirmar.igual(g[0].coordinates[0].length, 6, 'vértice inserido pelo ponto do meio');
        await ferramenta('desfazer');
        afirmar.igual(await geometrias(), inicio, 'um só passo de desfazer');

        // arrastar o mapa sobre a borda, longe das alças: o mapa se move, a feição não muda
        await page.evaluate(() => window.__mapaTeste.setView([-15.798, -47.893], 17));
        await quadro();
        await tocar([-47.8935, -15.798]);
        const borda = await px([-47.892, -15.797]);
        await arrastarPx(borda, [borda[0] - 60, borda[1]]);
        afirmar.igual(await geometrias(), inicio, 'arrastar sobre a borda não insere vértice');
        afirmar.ok(Math.abs((await px([-47.892, -15.797]))[0] - borda[0]) > 30, 'o mapa se move');

        // aderência ao vértice do vizinho: a mesma coordenada
        await page.evaluate(() => window.__mapaTeste.setView([-15.796, -47.8955], 15));
        await quadro();
        const alvo = await px([-47.895, -15.794]);
        await arrastarPx(await px([-47.896, -15.796]), [alvo[0] + 3, alvo[1] + 4]);
        g = await geometrias();
        afirmar.ok(g[0].coordinates[0].some(c => c[0] === -47.895 && c[1] === -15.794), 'adere ao vértice vizinho: ' + JSON.stringify(g[0]));
        await ferramenta('desfazer');

        // vértice que faz as bordas se cruzarem: volta para onde estava, com aviso
        await tocar([-47.894, -15.798]);
        const canto = await px([-47.896, -15.8]), longe = await px([-47.89, -15.7985]);
        await arrastarPx(canto, longe);
        afirmar.igual(await geometrias(), inicio, 'o cruzamento é desfeito');
        afirmar.ok(/bordas do polígono se cruzariam/.test(await toast()), 'aviso: ' + await toast());

        // traçar: o 4º vértice cruzaria a primeira borda (recusado); outro no lugar dele, e o toque no primeiro fecha
        await page.waitForTimeout(2600);   // o aviso não se repete em 2,5 s
        await ferramenta('poligono');
        const [ox, oy] = await px([-47.898, -15.801]);
        const P = [[ox, oy], [ox + 90, oy], [ox + 90, oy + 90]];
        for (const p of P) await tocarPx(p);
        await tocarPx([ox + 45, oy - 60]);
        afirmar.ok(/se cruzariam/.test(await toast()), 'vértice recusado ao traçar: ' + await toast());
        await tocarPx([ox, oy + 90]);
        await tocarPx([ox, oy]);
        g = await geometrias();
        afirmar.ok(g.length === 3 && g[2].type === 'Polygon' && g[2].coordinates[0].length === 5, 'polígono traçado com 4 vértices: ' + JSON.stringify(g[2]));

        // toque longo: o menu de contexto da feição
        await ferramenta('selecionar');
        const dentro = await px([-47.898, -15.792]);
        await dedo('touchStart', dentro); await page.waitForTimeout(1200); await dedo('touchEnd');
        afirmar.ok(await page.evaluate(() => /Propriedades/.test(document.querySelector('.menu-contexto').innerText)), 'o toque longo abre o menu da feição');
        afirmar.semErros(erros);
        await contexto.close();
    },
};

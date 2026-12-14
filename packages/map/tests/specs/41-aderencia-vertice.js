/* Aderência ao arrastar um vértice (Chromium): com Habilitar aderência (Configurações > Desenho), o vértice arrastado
 * até perto do vértice de outra feição cai nele; desligada, fica onde foi solto. */
const { afirmar, ligarSelecionar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quadrado = (x0, nome) => ({ type: 'Feature', properties: { nome }, geometry: { type: 'Polygon', coordinates: [[[x0, -15.85], [x0 + 0.05, -15.85], [x0 + 0.05, -15.8], [x0, -15.8], [x0, -15.85]]] } });

module.exports = {
    nome: 'Aderência ao arrastar um vértice: segue Habilitar aderência',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        await page.setInputFiles('#camadas-arquivo', { name: 'q.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [quadrado(-47.95, 'A'), quadrado(-47.88, 'B')] })) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.waitForTimeout(500);
        const [a, b] = await page.evaluate(() => [...document.querySelectorAll('[class*=leaflet-camada-] path')].map(p => { const r = p.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }).sort((p, q) => p.x - q.x));
        await page.click('.camada-item[data-camada] .queue-item-name');
        await page.click('#ferr-editar');
        await page.waitForSelector('.camada-em-edicao');
        await ligarSelecionar(page);
        const verticeB = [b.x + 0.5, b.y + b.h - 0.5];                 // o de baixo à esquerda de B (-47.88, -15.85)
        const pertoDeA = [a.x + a.w + 8, a.y + a.h - 6];               // a 10 px do de baixo à direita de A (-47.90, -15.85)
        const arrastar = async () => {
            await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2);      // seleciona B
            await page.waitForTimeout(200);
            await page.mouse.move(...verticeB, { steps: 3 });
            await page.mouse.down();
            await page.mouse.move(...pertoDeA, { steps: 8 });
            await page.mouse.up();
            await page.waitForTimeout(300);
            return page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); return state.rascunho.find(f => f.properties.nome === 'B').geometry.coordinates[0][0]; });
        };
        const perto = (p, q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;
        const com = await arrastar();
        afirmar.ok(perto(com, [-47.9, -15.85]), 'com aderência, o vértice arrastado cai no vértice de A: ' + JSON.stringify(com));
        await page.keyboard.press('Control+z');
        await page.waitForTimeout(200);

        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('#settings-tab-desenho');
        await page.click('label[for="des-aderencia"]');
        await page.click('#settings-close');
        const sem = await arrastar();
        afirmar.ok(!perto(sem, [-47.9, -15.85]) && Math.abs(sem[0] + 47.9) < 0.01, 'sem aderência, fica onde foi solto (perto, mas fora do vértice): ' + JSON.stringify(sem));
        afirmar.igual(erros, [], 'sem erros no console');
        await page.close();
    },
};

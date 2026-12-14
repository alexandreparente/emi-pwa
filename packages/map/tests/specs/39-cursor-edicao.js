/* Feição selecionada no mapa antes de Editar (Chromium): o toque no caminho do Leaflet não pode deixar o Terra Draw preso no
 * estado de arrasto; em edição, o cursor muda sobre o vértice (mover) e sobre o ponto do meio (cruz), como quando a feição
 * é selecionada depois de Editar; sobre a feição, a mão de apontar; nas ferramentas que esperam o toque numa feição
 * (Mesclar, Separar sobrepostas, Excluir vértice), a mão de apontar no mapa todo. */
const { afirmar, ligarSelecionar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quadrado = { type: 'Feature', properties: { nome: 'Q' }, geometry: { type: 'Polygon', coordinates: [[[-47.95, -15.85], [-47.85, -15.85], [-47.85, -15.75], [-47.95, -15.75], [-47.95, -15.85]]] } };

module.exports = {
    nome: 'Cursor da edição: mão de apontar na feição; com a feição selecionada antes de Editar, mover no vértice e cruz no ponto do meio',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        await page.setInputFiles('#camadas-arquivo', { name: 'q.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [quadrado] })) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.waitForTimeout(500);
        const r = await page.evaluate(() => { const b = document.querySelector('[class*=leaflet-camada-] path').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
        const meio = [r.x + r.w / 2, r.y + r.h / 2], vertice = [r.x + 0.5, r.y + r.h - 0.5], lado = [r.x + 0.5, r.y + r.h / 2];
        await ligarSelecionar(page);
        await page.mouse.click(...meio);   // selecionada fora da edição, no caminho do Leaflet
        await page.waitForTimeout(300);
        afirmar.ok(await page.evaluate(async () => !!(await import('./js/nucleo/aplicativo-estado.js')).state.feicaoAtual), 'feição selecionada antes de Editar');
        await page.click('#ferr-editar');
        await page.waitForSelector('.camada-em-edicao');
        const cursor = async (pt) => { await page.mouse.move(...pt, { steps: 4 }); await page.waitForTimeout(150); return page.evaluate(() => getComputedStyle(document.querySelector('.leaflet-container')).cursor); };
        afirmar.igual(await cursor(meio), 'pointer', 'sobre a feição, a mão de apontar (como fora da edição)');
        afirmar.igual(await cursor(vertice), 'move', 'sobre o vértice, o cursor de mover');
        afirmar.igual(await cursor(lado), 'crosshair', 'sobre o ponto do meio, a cruz');
        afirmar.igual(await cursor([r.x - 60, r.y - 60]), 'grab', 'fora da feição, a mão do mapa');
        const fora = [r.x - 80, r.y + r.h / 2];   // no mapa, à esquerda da feição
        // Mesclar, Separar sobrepostas e Excluir vértice (esperam o toque numa feição): a mão de apontar no mapa todo
        await page.mouse.click(...meio);
        await page.waitForTimeout(200);
        for (const id of ['ferr-unir', 'ferr-sobrepostas', 'ferr-vertice']) {
            await page.click('#' + id);
            afirmar.igual(await cursor(fora), 'pointer', id + ': a mão de apontar');
            await page.click('#ferr-selecionar');
            await page.mouse.click(...meio);   // a feição volta a ficar selecionada
            await page.waitForTimeout(200);
        }
        afirmar.igual(await cursor(fora), 'grab', 'de volta a Selecionar, a mão do mapa fora da feição');
        afirmar.igual(erros, [], 'sem erros no console');
        await page.close();
    },
};

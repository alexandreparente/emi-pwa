/* Menu Salvar em arquivo em tela pequena (Chromium): abre sobre o mapa, na altura da barra de zoom, e nenhum item fica coberto. */
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const AREA = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Q' }, geometry: { type: 'Polygon',
    coordinates: [[[-47.9, -15.8], [-47.89, -15.8], [-47.89, -15.79], [-47.9, -15.79], [-47.9, -15.8]]] } }] };

module.exports = {
    nome: 'Menu Salvar em arquivo em tela pequena: a barra de zoom não cobre os itens, e Camada em KML exporta',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 400, 760);
        await page.setInputFiles('#camadas-arquivo', { name: 'area.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(AREA)) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        afirmar.igual((await page.innerText('#exportar-btn')).trim(), 'Salvar em arquivo', 'nome do botão do rodapé');
        await page.click('#exportar-btn');
        await page.waitForSelector('#exportar-menu:not([hidden])');
        const cobertos = await page.evaluate(() => [...document.querySelectorAll('#exportar-menu .br-item')].filter(b => {
            const r = b.getBoundingClientRect();
            return [.1, .5, .9].some(k => !b.contains(document.elementFromPoint(r.x + r.width * k, r.y + r.height / 2)));
        }).map(b => b.id));
        afirmar.igual(cobertos, [], 'itens do menu cobertos por outra parte da tela');
        const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportar-kml')]);
        afirmar.igual(/\.kml$/.test(dl.suggestedFilename()), true, 'Camada em KML baixa o arquivo');
        afirmar.igual(erros, [], 'sem erros na página');
    }
};

/* Menu Salvar em tela pequena (Chromium): abre sobre o mapa, na altura da barra de zoom, e nenhum item fica coberto. */
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const AREA = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Q' }, geometry: { type: 'Polygon',
    coordinates: [[[-47.9, -15.8], [-47.89, -15.8], [-47.89, -15.79], [-47.9, -15.79], [-47.9, -15.8]]] } }] };

module.exports = {
    nome: 'Menu Salvar em tela pequena: a barra de zoom não cobre os itens, e Camada em KML exporta',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 400, 760);
        await page.setInputFiles('#camadas-arquivo', { name: 'area.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(AREA)) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        // em tela pequena, só o ícone num botão redondo, como o Salvar dos outros apps (o nome fica no aria-label e na dica)
        const botao = () => page.evaluate(() => { const b = document.getElementById('exportar-btn'), r = b.getBoundingClientRect();
            return { texto: b.innerText.trim(), nome: b.getAttribute('aria-label'), dica: b.title, redondo: Math.abs(r.width - r.height) < 1 && getComputedStyle(b).borderRadius === '50%', icone: !!b.querySelector('.icone-floppy-disk').getBoundingClientRect().width }; });
        afirmar.igual(await botao(), { texto: '', nome: 'Salvar', dica: 'Salvar', redondo: true, icone: true }, 'Salvar no celular: só o ícone');
        await page.setViewportSize({ width: 1200, height: 760 });
        afirmar.igual((await botao()).texto, 'Salvar', 'Salvar em tela grande: com o texto');
        await page.setViewportSize({ width: 400, height: 760 });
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

/* Minha posição seguindo (Chromium, GPS simulado): começa no zoom 17; o zoom (botão −) continua seguindo, no nível
 * escolhido, e a leitura seguinte não volta ao 17; Ajustar para de seguir, e a leitura seguinte não desfaz o enquadramento;
 * tocar de novo volta a seguir. */
const { afirmar } = require('../lib');

module.exports = {
    nome: 'Minha posição: o zoom continua seguindo no nível escolhido; Ajustar para de seguir',
    async run(ctx) {
        const contexto = await ctx.browser.newContext({ viewport: { width: 1400, height: 850 }, permissions: ['geolocation'], geolocation: { latitude: -15.8, longitude: -47.9, accuracy: 5 }, serviceWorkers: 'block' });
        const page = await contexto.newPage();
        const erros = [];
        page.on('pageerror', e => erros.push(e.message));
        await page.addInitScript(() => {
            let l;
            Object.defineProperty(window, 'L', { configurable: true, get: () => l, set: (v) => { l = v; if (v && v.Map) v.Map.addInitHook(function () { window.__mapaTeste = this; }); } });
        });
        await page.route(/tile\.openstreetmap\.org/, r => r.abort());
        await page.goto(ctx.url + '/app.html');
        await page.waitForSelector('.leaflet-container');
        const vista = () => page.evaluate(() => { const m = window.__mapaTeste, c = m.getCenter();
            return { z: m.getZoom(), lat: +c.lat.toFixed(4), lon: +c.lng.toFixed(4), gps: document.getElementById('mapa-posicao').dataset.gps || '' }; });
        const ler = async (lat, lon) => { await contexto.setGeolocation({ latitude: lat, longitude: lon, accuracy: 5 }); await page.waitForTimeout(1200); };

        await page.click('#mapa-posicao');
        await page.waitForFunction(() => document.getElementById('mapa-posicao').dataset.gps === 'seguindo' && window.__mapaTeste.getZoom() >= 17);
        let v = await vista();
        afirmar.ok(v.z === 17 && v.lat === -15.8 && v.lon === -47.9, 'Minha posição: centrado, zoom 17: ' + JSON.stringify(v));

        // zoom: continua seguindo, no nível escolhido
        for (let i = 0; i < 2; i++) { await page.click('#mapa-menos'); await page.waitForTimeout(500); }
        await ler(-15.801, -47.901);
        v = await vista();
        afirmar.ok(v.z === 15 && v.gps === 'seguindo' && v.lat === -15.801 && v.lon === -47.901, 'depois do zoom, a leitura nova centra no zoom escolhido: ' + JSON.stringify(v));

        // Ajustar, com uma camada selecionada longe da posição: para de seguir e enquadra a camada; a leitura seguinte não
        // mexe no mapa
        const camada = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { nome: 'Longe' }, geometry: { type: 'Polygon', coordinates: [[[-43.2, -22.9], [-43.19, -22.9], [-43.19, -22.89], [-43.2, -22.89], [-43.2, -22.9]]] } }] });
        await page.setInputFiles('#camadas-arquivo', { name: 'longe.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(camada) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.click('.camada-item[data-camada] .queue-item-name');
        await ler(-15.8015, -47.9015);   // o carregar enquadrou a camada; Minha posição volta a seguir para o teste
        await page.click('#mapa-posicao');
        await page.waitForTimeout(800);
        afirmar.igual((await vista()).gps, 'seguindo', 'seguindo de novo');
        await page.click('#mapa-ajustar');
        await page.waitForTimeout(800);
        const ajustada = await vista();
        afirmar.igual(ajustada.gps, 'ligado', 'Ajustar para de seguir');
        afirmar.ok(ajustada.lat < -22.88 && ajustada.lat > -22.91 && ajustada.lon > -43.21 && ajustada.lon < -43.18 && ajustada.z >= 14, 'Ajustar enquadra a camada selecionada, sem a posição: ' + JSON.stringify(ajustada));
        await ler(-15.802, -47.902);
        afirmar.igual(await vista(), ajustada, 'a leitura seguinte não desfaz o Ajustar');

        // tocar de novo volta a seguir
        await page.click('#mapa-posicao');
        await page.waitForTimeout(800);
        v = await vista();
        afirmar.ok(v.gps === 'seguindo' && v.lat === -15.802 && v.lon === -47.902, 'tocar de novo volta a seguir: ' + JSON.stringify(v));
        await contexto.close();
        afirmar.ok(!erros.length, 'sem erros: ' + erros.join(' | '));
    },
};

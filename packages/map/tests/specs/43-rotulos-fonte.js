/* Configurações > Rótulos (Chromium): Tamanho da fonte do nome e de cada medida. Padrão de 12 px em todos; muda o rótulo no
 * mapa na hora, só o do elemento; valor inválido volta ao guardado; a escolha fica guardada ao recarregar. */
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const QUADRADO = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Lote' }, geometry: { type: 'Polygon',
    coordinates: [[[-47.9, -15.8], [-47.89, -15.8], [-47.89, -15.79], [-47.9, -15.79], [-47.9, -15.8]]] } }] };

module.exports = {
    nome: 'Rótulos: tamanho da fonte do nome e de cada medida (padrão, mapa, valor inválido, guardado)',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const saneada = await page.evaluate(async () => (await import('./js/persistencia/preferencias.js')).sanearPreferencias({ rotulosFonte: { nome: 99, poligono: { area: 20, perimetro: '14' }, linha: 'x' } }).rotulosFonte);
        afirmar.igual(saneada, { nome: 12, poligono: { area: 20, perimetro: 12, segmento: 12, vertice: 12 }, linha: { total: 12, segmento: 12, vertice: 12 }, ponto: { numero: 12, coordenadas: 12 } }, 'valores estranhos voltam ao padrão');

        await page.setInputFiles('#camadas-arquivo', { name: 'quadrado.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(QUADRADO)) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await page.click('.camada-item:nth-child(1) .queue-item-name');
        await page.click('#ferr-grupo-rotulos');
        await page.click('#ferr-rotulos');
        await page.click('#ferr-medidas');
        await page.waitForSelector('.rotulo-area', { state: 'attached' });   // o marcador tem 0 × 0 px: o Playwright o dá por oculto
        /** Tamanho na tela de cada linha do rótulo do polígono: [nome, área] */
        const tamanhos = () => page.evaluate(() => [...document.querySelectorAll('.rotulo-area > span > span')].map(e => getComputedStyle(e).fontSize));
        afirmar.igual(await tamanhos(), ['12px', '12px'], 'padrão no mapa');

        const abrirAba = async () => {
            await page.click('#settings-btn');
            await page.waitForSelector('#settings-dialog[open]');
            await page.click('#settings-tab-rotulos');
        };
        const mudar = async (qual, valor) => { await page.fill('#rot-fonte-' + qual, valor); await page.press('#rot-fonte-' + qual, 'Tab'); await page.waitForTimeout(200); };
        await abrirAba();
        await mudar('nome', '18');
        afirmar.igual(await tamanhos(), ['18px', '12px'], 'só o nome muda');
        await mudar('poligono-area', '20');
        afirmar.igual(await tamanhos(), ['18px', '20px'], 'só a área muda');
        await mudar('nome', '50');
        await mudar('poligono-area', '');
        afirmar.igual([await page.inputValue('#rot-fonte-nome'), await page.inputValue('#rot-fonte-poligono-area')], ['18', '20'], 'valor inválido volta ao guardado');

        await page.reload();
        await page.waitForSelector('.rotulo-area', { state: 'attached' });   // o marcador tem 0 × 0 px: o Playwright o dá por oculto
        afirmar.igual(await tamanhos(), ['18px', '20px'], 'guardados ao recarregar');
        afirmar.semErros(erros);
        await page.close();
    }
};

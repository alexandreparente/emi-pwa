const { abrir, esperarRender, fixture, afirmar } = require('../lib');

/** Canto inferior esquerdo do retângulo em SIRGAS 2000, pelo PROJ 9.8.1 */
const LAT = -15.377175941839866, LON = -45.00041803579795;

/* GeoPackage carregado pela tela, no navegador e sob a CSP do app: as bibliotecas (sql.js e WKB do OpenLayers) só são
 * pedidas quando um .gpkg é aberto. fixtures/area-sad69-96.gpkg (gerado pelo GDAL): um retângulo de 2 km × 1 km em SAD69(96) /
 * UTM 23S, que tem de cair no lugar dado pelo PROJ para o SIRGAS 2000. */
module.exports = {
    nome: 'GeoPackage pela tela: bibliotecas sob demanda, atributos e lugar certo (SAD69(96))',
    async run(ctx) {
        const { page, erros } = await abrir(ctx);
        // os pedidos feitos depois da abertura (o app já está pronto quando abrir() devolve a página)
        const libs = new Set();
        page.on('request', r => { const m = /vendor\/(sqljs|ol-wkb)\//.exec(r.url()); if (m) libs.add(m[1]); });
        afirmar.igual(await page.evaluate(() => typeof globalThis.initSqlJs), 'undefined', 'sql.js fora da abertura do app');
        await page.setInputFiles('#arquivo', fixture('area-sad69-96.gpkg'));
        await page.waitForFunction(() => window.__emilayout && document.querySelector('#lista-arquivos .camada-item:not(.is-fixa)'), null, { timeout: 15000 });
        await esperarRender(page, 1500);
        afirmar.igual([...libs].sort(), ['ol-wkb', 'sqljs'], 'as duas bibliotecas, na primeira leitura');
        const f = await page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); const x = state.arquivos[0].features; return { n: x.length, nome: x[0].name, canto: x[0].rings[0][0] }; });
        afirmar.igual([f.n, f.nome], [1, 'Lote 1'], 'feição e nome');
        const [lat, lon] = f.canto, m = Math.hypot((lat - LAT) * 111320, (lon - LON) * 111320 * Math.cos(LAT * Math.PI / 180));
        afirmar.ok(m < 0.01, `canto a ${m.toFixed(3)} m do valor do PROJ`);
        afirmar.semErros(erros);
        await page.close();
    }
};

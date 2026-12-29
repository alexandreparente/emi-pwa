/* Arquivo com mais de um tipo de feição no EMILayout (Chromium): uma camada por tipo; a de polígonos é a principal e fica embaixo; as
 * definições salvas trazem as mesmas camadas; um polígono inválido só impede a camada de polígonos. */
const { afirmar, abrir, esperarRender } = require('../lib');

const A = (anel) => ({ type: 'Feature', properties: { nome: 'lote' }, geometry: { type: 'Polygon', coordinates: [anel] } });
const L = { type: 'Feature', properties: { nome: 'cerca' }, geometry: { type: 'LineString', coordinates: [[-35, -7.1], [-34.99, -7.09]] } };
const P = { type: 'Feature', properties: { nome: 'marco' }, geometry: { type: 'Point', coordinates: [-34.995, -7.095] } };
const BOM = [[-35, -7.1], [-34.99, -7.1], [-34.99, -7.09], [-35, -7.09], [-35, -7.1]], LACO = [[-35, -7.1], [-34.99, -7.09], [-34.99, -7.1], [-35, -7.09], [-35, -7.1]];
const arquivo = (name, features) => ({ name, mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features })) });

module.exports = {
    nome: 'Arquivo misto: uma camada por tipo, principal, ordem, definições e polígono inválido',
    async run(ctx) {
        const { page, erros } = await abrir(ctx);
        const camadas = () => page.evaluate(() => window.__emilayout.st.arquivos.map(c => [c.nome, c.features.map(f => f.kind).join(), c.principal]));
        await page.setInputFiles('#arquivo', arquivo('campo.geojson', [P, A(BOM), L]));
        await page.waitForFunction(() => window.__emilayout.st.arquivos.length === 3);
        await esperarRender(page);
        const esperadas = [['campo (pontos)', 'point', false], ['campo (linhas)', 'line', false], ['campo (polígonos)', 'poly', true]];
        afirmar.igual(await camadas(), esperadas, 'camadas, com os pontos por cima e a de polígonos principal');
        afirmar.igual(await page.evaluate(() => new Set(window.__emilayout.st.arquivos.map(c => c.cor)).size), 3, 'cada camada com a sua cor');

        // as definições guardam o tipo: as mesmas três camadas voltam
        const relidas = await page.evaluate(async () => {
            const { descreverCamada, restaurarCamada } = await import('./js/nucleo/camadas/modelo-camada.js');
            const { parseVector } = await import('./base/nucleo/vector/readers.js'), { parteDoTipo } = await import('./base/nucleo/vector/por-tipo.js');
            return JSON.parse(JSON.stringify(window.__emilayout.st.arquivos.map(descreverCamada))).map(a => restaurarCamada(a, parteDoTipo(parseVector(a.text, a.file), a.geometria).features)).map(c => [c.nome, c.features.map(f => f.kind).join(), c.principal]);
        });
        afirmar.igual(relidas, esperadas, 'relidas das definições');

        // polígono que se cruza: aviso, e a linha do mesmo arquivo entra
        await page.setInputFiles('#arquivo', arquivo('ruim.geojson', [A(LACO), L]));
        await page.waitForFunction(() => window.__emilayout.st.arquivos.length === 4);
        afirmar.ok((await camadas()).some(c => c[0] === 'ruim (linhas)'), 'a camada de linhas entra');
        afirmar.ok(/ruim\.geojson: geometria inválida.*A camada \(polígonos\) não foi carregada/.test(await page.textContent('#avisos-vetor')), 'aviso da camada recusada');
        afirmar.semErros(erros);
        await page.close();
    }
};

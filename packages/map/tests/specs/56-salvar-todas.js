/* Salvar todas (Chromium): um GeoJSON por camada nova ou alterada, com o nome da camada, na pasta escolhida (aqui, a pasta
 * privada do navegador no lugar da janela do sistema); não troca arquivo que já está na pasta; cancelar a escolha não salva
 * nada; sem a API de pasta, baixa um a um. */
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

module.exports = {
    nome: 'Salvar todas: um arquivo por camada na pasta escolhida, sem trocar os que já estão nela; sem a API, downloads',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 400, 760);
        const abrirMenu = async () => { await page.click('#exportar-btn'); await page.waitForSelector('#exportar-menu:not([hidden])'); };
        const ponto = (nome) => ({ type: 'Feature', properties: { nome }, geometry: { type: 'Point', coordinates: [-47.9, -15.8] } });
        const criar = (nome) => page.evaluate(async ([n, f]) => { const { bus } = await import('./js/nucleo/aplicativo-estado.js');
            bus.emit('criar-camada', { nome: n, tipo: 'ponto', campos: [], feicao: f }); }, [nome, ponto(nome)]);
        const faltam = () => page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); return state.camadas.filter(c => c.semArquivo).map(c => c.nome); });
        const naPasta = () => page.evaluate(async () => { const r = {}; for await (const [n, h] of (await navigator.storage.getDirectory()).entries()) r[n] = await (await h.getFile()).text(); return r; });

        await page.setInputFiles('#camadas-arquivo', { name: 'original.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [ponto('o')] })) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await abrirMenu();
        afirmar.ok(await page.isDisabled('#exportar-todas'), 'só camada de arquivo sem alterações: Salvar todas inativo');
        await page.keyboard.press('Escape');
        await criar('Poços: área 1/2');
        await criar('Trilhas');

        // cancelar a escolha da pasta
        await page.evaluate(() => { window.showDirectoryPicker = async () => { throw new DOMException('cancelado', 'AbortError'); }; });
        if (await page.isHidden('#exportar-menu')) await abrirMenu();
        await page.click('#exportar-todas');
        await page.waitForTimeout(200);
        afirmar.igual((await faltam()).length, 2, 'cancelar a escolha: nada salvo');

        // na pasta, que já tem um Trilhas.geojson
        await page.evaluate(async () => {
            const raiz = await navigator.storage.getDirectory(), a = await (await raiz.getFileHandle('Trilhas.geojson', { create: true })).createWritable();
            await a.write('o que já estava'); await a.close();
            window.showDirectoryPicker = async () => raiz;
        });
        if (await page.isHidden('#exportar-menu')) await abrirMenu();
        await page.click('#exportar-todas');
        await page.waitForFunction(() => /2 camadas salvas na pasta/.test(document.getElementById('toast').innerText));
        const p = await naPasta();
        afirmar.igual(Object.keys(p).sort(), ['Poços- área 1-2.geojson', 'Trilhas (2).geojson', 'Trilhas.geojson'], 'um arquivo por camada nova, com o nome dela');
        afirmar.igual([p['Trilhas.geojson'], JSON.parse(p['Trilhas (2).geojson']).features[0].properties.nome], ['o que já estava', 'Trilhas'], 'o arquivo que já estava na pasta não muda');
        afirmar.igual(await faltam(), [], 'as camadas ficam como salvas em arquivo');
        if (await page.isHidden('#exportar-menu')) await abrirMenu();
        afirmar.ok(await page.isDisabled('#exportar-todas'), 'nada mais a salvar: inativo');
        await page.keyboard.press('Escape');

        // sem a API de pasta: um download por camada
        await page.evaluate(() => { window.showDirectoryPicker = undefined; });
        await criar('A'); await criar('B');
        const nomes = [];
        page.on('download', d => nomes.push(d.suggestedFilename()));
        if (await page.isHidden('#exportar-menu')) await abrirMenu();
        await page.click('#exportar-todas');
        await page.waitForFunction(() => /2 camadas salvas, um download para cada uma/.test(document.getElementById('toast').innerText));
        afirmar.igual(nomes.sort(), ['A.geojson', 'B.geojson'], 'sem a API: um download por camada');
        afirmar.igual(await faltam(), [], 'marcadas como salvas em arquivo');
        afirmar.semErros(erros);
        await page.close();
    }
};

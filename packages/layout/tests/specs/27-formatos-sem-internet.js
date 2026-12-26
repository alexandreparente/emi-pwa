/* Tudo o que o aplicativo pede sob demanda funciona sem internet depois de uma única visita, sem uso anterior (a instalação do
 * sw.js baixa o aplicativo inteiro; ver o spec 116): com o servidor desligado, o aplicativo recarrega, abre um GeoPackage,
 * carrega a pdf-lib (GeoPDF) e lê a malha do IBGE. */
const { afirmar, fixture, servir } = require('../lib');

module.exports = {
    nome: 'Sem internet: GeoPackage, GeoPDF e malha do IBGE sem uso anterior',
    async run(ctx) {
        const srv = await servir(), contexto = await ctx.browser.newContext({ viewport: { width: 1600, height: 1000 } });
        let ligado = true;
        try {
            const page = await contexto.newPage(), erros = [];
            page.on('pageerror', e => erros.push(e.message));
            const pronto = () => page.waitForFunction(() => window.__emilayout && document.querySelectorAll('.br-select').length > 0, null, { timeout: 20000 });
            await page.goto(srv.url + '/app.html'); await pronto();
            await page.evaluate(() => navigator.serviceWorker.ready);   // instalado: o aplicativo inteiro na cópia
            afirmar.igual(await page.evaluate(() => ['initSqlJs', 'PDFLib'].filter(n => n in globalThis)), [], 'as bibliotecas não executam na abertura');

            srv.fechar(); ligado = false;
            await page.reload(); await pronto();
            afirmar.ok(await page.evaluate(() => fetch('nao-existe').then(() => false, () => true)), 'servidor desligado');
            await page.setInputFiles('#arquivo', fixture('area-sad69-96.gpkg'));
            await page.waitForFunction(() => document.querySelector('#lista-arquivos .camada-item:not(.is-fixa)'), null, { timeout: 15000 });
            const r = await page.evaluate(async () => {
                const { carregarPdfLib } = await import('./base/plataforma/catalogos/pdf-lib.js'), { malhaDoPonto } = await import('./js/report/malha-ibge.js');
                return [typeof (await carregarPdfLib()).PDFDocument, (await malhaDoPonto(-7.12, -34.86)).municipios.length];
            });
            afirmar.igual(r, ['function', 223], 'pdf-lib e malha do IBGE (estados e os municípios da Paraíba)');
            afirmar.semErros(erros);
        } finally { await contexto.close(); if (ligado) srv.fechar(); }
    }
};

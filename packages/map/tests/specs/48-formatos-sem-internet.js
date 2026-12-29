/* Todos os formatos abrem sem internet depois de uma única visita, sem uso anterior (a instalação do sw.js baixa o aplicativo
 * inteiro; ver o spec 116): com o servidor desligado, o aplicativo recarrega e abre GeoPackage, FlatGeobuf, GeoPDF, PMTiles e
 * rede de ruas, e a PDF.js desenha as imagens que pedem decodificador à parte: JPEG 2000 e CCITT (fixtures/imagem-*.pdf, um
 * quadrado de 64 × 64 com o canto superior esquerdo de outra cor). */
const fs = require('fs'), path = require('path');
const { afirmar, escolher, servir, mapaPronto } = require('../lib');

const FIX = path.join(__dirname, '..', 'fixtures');
module.exports = {
    nome: 'Sem internet: GeoPackage, FlatGeobuf, GeoPDF, PMTiles e rede de ruas abrem sem uso anterior',
    async run(ctx) {
        const srv = await servir(), contexto = await ctx.browser.newContext({ viewport: { width: 1400, height: 850 } });
        let ligado = true;
        try {
            await contexto.route(/tile\.openstreetmap\.org/, r => r.abort());
            const page = await contexto.newPage(), erros = [];
            page.on('pageerror', e => erros.push(e.message));
            const pronto = async () => { await mapaPronto(page); await page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0); };
            await page.goto(srv.url + '/app.html'); await pronto();
            await page.evaluate(() => navigator.serviceWorker.ready);   // instalado: o aplicativo inteiro na cópia
            afirmar.igual(await page.evaluate(() => ['initSqlJs', 'flatgeobuf', 'pmtiles', 'PDFLib'].filter(n => n in globalThis)), [], 'as bibliotecas não executam na abertura');

            srv.fechar(); ligado = false;
            await page.reload();
        await mapaPronto(page); await pronto();
            afirmar.ok(await page.evaluate(() => fetch('nao-existe').then(() => false, () => true)), 'servidor desligado');

            const n = (q) => page.waitForFunction((q) => document.querySelectorAll('.camada-item').length === q, q, { timeout: 15000 });
            await page.setInputFiles('#camadas-arquivo', path.join(FIX, 'municipios.gpkg')); await n(1);
            await page.setInputFiles('#camadas-arquivo', path.join(FIX, 'car.fgb')); await n(2);
            await page.setInputFiles('#camadas-arquivo', path.join(FIX, 'geopdf-emilayout.pdf'));
            await page.click('.pergunta-dialog[open] .br-button:has-text("Página 1 · Mapa 1")'); await n(3);

            for (const [arq, canto, resto] of [['imagem-jpeg2000.pdf', [20, 160, 60], [200, 30, 30]], ['imagem-ccitt.pdf', [0, 0, 0], [255, 255, 255]]]) {
                const cores = await page.evaluate(async (b64) => {
                    const { carregarPdfJs, abrirPdf } = await import('./js/catalogos/pdfjs.js');
                    const doc = await abrirPdf(await carregarPdfJs(), Uint8Array.from(atob(b64), c => c.charCodeAt(0))), pagina = await doc.getPage(1);
                    const c = document.createElement('canvas'); c.width = c.height = 64;
                    const g = c.getContext('2d');
                    await pagina.render({ canvasContext: g, viewport: pagina.getViewport({ scale: 1 }) }).promise;
                    return [[10, 10], [50, 50]].map(([x, y]) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3));
                }, fs.readFileSync(path.join(FIX, arq)).toString('base64'));
                afirmar.igual(cores, [canto, resto], arq);
            }

            await page.click('#settings-btn');
            await page.click('#settings-tab-mapabase');
            await escolher(page, 'settings-mapabase-tipo', 'pmtiles');
            await page.setInputFiles('#settings-mapabase-arquivo', path.join(FIX, 'mapa.pmtiles'));
            await page.click('#settings-mapabase-add');
            await page.waitForFunction(() => /em uso/.test(document.getElementById('settings-mapabase-msg').innerText), null, { timeout: 15000 });
            const rede = await page.evaluate(async (b64) => {
                const w = new Worker('js/pesquisa/trabalhador.js', { type: 'module' });
                return new Promise((ok) => {
                    w.onmessage = ({ data }) => ok(data.ok ? data.perfis.length > 0 : data.erro);
                    w.onerror = () => ok('o motor não carregou');
                    w.postMessage({ id: 1, tipo: 'abrir', rede: 'r', arquivo: new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))]) });
                });
            }, fs.readFileSync(path.join(FIX, 'monaco.efrb')).toString('base64'));
            afirmar.igual(rede, true, 'rede de ruas');
            afirmar.semErros(erros);
        } finally { await contexto.close(); if (ligado) srv.fechar(); }
    }
};

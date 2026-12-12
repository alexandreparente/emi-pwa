const { afirmar } = require('../lib');

/* Service worker em rede muito lenta (D7, plataforma/sw.js), nos 3 aplicativos. Depois de uma visita (cópia guardada):
 *   - a página demora mais que o limite (2,5 s): o app abre com a cópia, sem esperar a rede;
 *   - trava de versão: nessa abertura, nenhum arquivo vem da rede (uma folha de CSS servida "nova" não aparece), nem um
 *     pedido feito depois de o navegador reiniciar o service worker;
 *   - a abertura seguinte, mesmo lenta, já tem a versão nova trazida em segundo plano;
 *   - a página chega a tempo: os arquivos vêm da rede, como antes (a folha "nova" aparece).
 * A rede lenta e a folha nova são simuladas por context.route, que no Chromium também intercepta os pedidos do service worker. */
module.exports = {
    nome: 'Service worker: rede lenta abre com a cópia, sem misturar versões; rede boa usa a versão publicada',
    async run(ctx) {
        const contexto = await ctx.browser.newContext({ viewport: { width: 1440, height: 900 } });
        const page = await contexto.newPage();
        const erros = [];
        page.on('pageerror', e => erros.push(e.message));
        const pronto = () => page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0, null, { timeout: 20000 });
        // 1ª visita: o service worker se instala; 2ª: ele atende todos os pedidos e guarda a cópia
        await page.goto(ctx.url + '/app.html');
        await pronto();
        await page.evaluate(() => navigator.serviceWorker.ready);
        await page.reload(); await pronto();
        afirmar.ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'service worker no controle da página');

        // a versão "nova" publicada: a folha base.css com uma marca
        await contexto.route('**/interface/css/base.css', async (rota) => {
            const resp = await rota.fetch();
            await rota.fulfill({ response: resp, body: (await resp.text()) + '\n:root { --marca-d7: nova; }' });
        });
        const marca = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--marca-d7').trim());

        // rede lenta: a página demora 6 s
        await contexto.route('**/app.html', async (rota) => { await new Promise(r => setTimeout(r, 6000)); await rota.continue().catch(() => {}); });
        const t0 = Date.now();
        await page.reload({ waitUntil: 'domcontentloaded' }); await pronto();
        const tempo = Date.now() - t0;
        afirmar.ok(tempo < 5500, `rede lenta: abre com a cópia, sem esperar os 6 s da página (${tempo} ms)`);
        afirmar.igual(await marca(), '', 'trava de versão: a folha nova não entra numa abertura feita com a cópia');
        // pedido tardio na mesma abertura (a rede, em segundo plano, já trouxe a versão nova): continua a cópia
        const ler = () => page.evaluate(() => fetch('base/interface/css/base.css').then(r => r.text()));
        await page.waitForTimeout(500);
        afirmar.ok(!(await ler()).includes('--marca-d7'), 'trava de versão: pedido tardio na mesma abertura vem da cópia');
        // o navegador encerra o service worker (ocioso) e um arquivo é pedido depois: a trava continua valendo
        const cdp = await contexto.newCDPSession(page);
        await cdp.send('ServiceWorker.enable');
        await cdp.send('ServiceWorker.stopAllWorkers');
        afirmar.ok(!(await ler()).includes('--marca-d7'), 'trava de versão: pedido feito depois de reiniciar o service worker vem da cópia');

        // a abertura seguinte, ainda lenta, já abre com a versão nova trazida em segundo plano (página e folha)
        await page.waitForTimeout(6500);
        const t1 = Date.now();
        await page.reload({ waitUntil: 'domcontentloaded' }); await pronto();
        afirmar.ok(Date.now() - t1 < 5500 && await marca() === 'nova', `abertura seguinte lenta: cópia com a versão nova (${Date.now() - t1} ms, marca "${await marca()}")`);

        // rede boa: a página chega a tempo e a folha nova entra
        await contexto.unroute('**/app.html');
        await page.reload(); await pronto();
        afirmar.igual(await marca(), 'nova', 'rede boa: a versão publicada (a folha nova)');
        await contexto.close();
        afirmar.semErros(erros);
    }
};

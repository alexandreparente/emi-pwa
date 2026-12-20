const fs = require('fs'), path = require('path');
const { abrir, afirmar, RAIZ } = require('../lib');

/* Galeria genérica (editores/galeria/galeria.js): abre, lista o catálogo, escolher fecha o diálogo e a escolha fica destacada
 * na abertura seguinte. Vale para a galeria de logotipos (os dois apps, com dois logotipos do usuário, porque a lista oficial
 * sai vazia) e, se existir, para a de setas de norte. */
module.exports = {
    nome: 'Galeria genérica: logotipos (e setas de norte) abrem, escolhem e destacam',
    async run(ctx) {
        if (!fs.readFileSync(path.join(RAIZ, 'app.html'), 'utf8').includes('logo-gallery')) return;   // aplicativo sem logotipos (EMIMap)
        const { page, erros } = await abrir(ctx, fs.existsSync(path.join(__dirname, '../fixtures/area.kml')) ? { kml: 'area.kml' } : {});   // no EMILayout os cartões só habilitam com uma camada
        // sem dados os cartões ficam desabilitados; a galeria não depende disso (no EMIPhoto não há camada para carregar)
        await page.evaluate(() => document.querySelectorAll('fieldset[disabled]').forEach(f => f.disabled = false));
        // a lista oficial de logotipos sai vazia (sem marcas de órgãos públicos, spec 101): a galeria mostra os logotipos do usuário
        await page.evaluate(async () => {
            const { addItem } = await import('/js/persistencia/itens-usuario.js');
            const svg = (cor) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="${cor}"/></svg>`;
            await addItem('logos', { name: 'Teste A', svg: svg('#000') });
            await addItem('logos', { name: 'Teste B', svg: svg('#fff') });
        });
        const galerias = [['logo-gallery', 'logo-gallery-btn']];
        if (await page.$('#norte-gallery-btn')) galerias.push(['norte-gallery', 'norte-gallery-btn']);
        for (const [dlg, btn] of galerias) {
            await page.click('#' + btn);
            await page.waitForFunction(id => document.getElementById(id).open, dlg);
            const n = await page.locator(`#${dlg} .gallery-tile`).count();
            afirmar.ok(n > 0, `${dlg}: sem miniaturas`);
            afirmar.ok(await page.locator(`#${dlg} .gallery-tile img[src]`).count() === n, `${dlg}: miniatura sem imagem`);
            // a última miniatura da página à vista (a galeria de setas de norte pagina em carrossel)
            const ultima = page.locator(`#${dlg} .gallery-tile:visible`).last();
            const id = await ultima.getAttribute('data-id');
            await ultima.click();
            await page.waitForFunction(i => !document.getElementById(i).open, dlg);
            await page.click('#' + btn);
            const marcada = await page.locator(`#${dlg} .gallery-tile.selected`).evaluateAll(l => l.map(t => t.dataset.id));
            afirmar.igual(marcada, [id], `${dlg}: só a miniatura escolhida fica destacada`);
            await page.click(`#${dlg}-close`);
            await page.waitForFunction(i => !document.getElementById(i).open, dlg);
        }
        afirmar.semErros(erros);
        await page.close();
    }
};

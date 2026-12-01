const { abrir, afirmar } = require('../lib');

module.exports = {
    nome: 'Diálogos e versão: Configurações e editor de modelos abrem sem erros; versão vem do manifesto',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        const v = JSON.parse(require('fs').readFileSync(require('path').resolve(__dirname, '../../manifest.webmanifest'), 'utf8')).version;
        afirmar.igual(await page.textContent('.brand-sub'), 'Versão ' + v, 'versão exibida na marca');
        afirmar.ok((await page.title()).includes(v), 'versão no título da página');
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-tab-modelos', { state: 'visible' });
        for (const aba of await page.$$eval('[id^="settings-tab-"]', els => els.map(e => e.id))) {
            await page.click('#' + aba);
            await page.waitForTimeout(150);
        }
        await page.click('#settings-tab-modelos');
        await page.click('#settings-modelos-add');
        await page.waitForSelector('#ed-lista', { state: 'visible' });
        afirmar.ok(await page.evaluate(() => document.querySelectorAll('#ed-lista li').length) >= 1, 'o editor de modelos deve listar ao menos a página');
        afirmar.semErros(erros);
        await page.close();
    }
};

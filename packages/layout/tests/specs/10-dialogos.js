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
        // desfazer/refazer e zoom: botões flutuantes sobre o canvas (a barra de zoom é a dos apps), fora da barra de cima;
        // a página começa abaixo deles
        const fl = await page.evaluate(() => {
            const r = (id) => document.getElementById(id).getBoundingClientRect();
            const caixa = (id) => document.getElementById(id).closest('.viewport-toolbar');
            const pg = document.querySelector('#ed-vp .ed-pg').getBoundingClientRect(), vp = r('ed-vp');
            return {
                naBarra: document.querySelectorAll('.ed-barra button').length,
                desfazer: caixa('ed-undo')?.parentElement.className, zoom: caixa('ed-zp')?.parentElement.className,
                esquerda: r('ed-undo').left - vp.left < r('ed-zp').left - vp.left, ajustar: document.getElementById('ed-fit').textContent,
                undoInativo: document.getElementById('ed-undo').disabled,
                barras: [caixa('ed-undo').classList.contains('barra-flutuante'), caixa('ed-zp').classList.contains('barra-flutuante') && caixa('ed-fit') === caixa('ed-zp')], abaixo: pg.top >= caixa('ed-zp').getBoundingClientRect().bottom
            };
        });
        afirmar.igual([fl.naBarra, fl.desfazer, fl.zoom, fl.esquerda, fl.ajustar, fl.undoInativo, fl.barras, fl.abaixo],
            [0, 'ed-vp-caixa', 'ed-vp-caixa', true, 'Ajustar', true, [false, true], true], 'botões flutuantes do editor de modelos: ' + JSON.stringify(fl));
        const z0 = await page.textContent('#ed-zoom');
        await page.click('#ed-zp');
        afirmar.ok(await page.textContent('#ed-zoom') !== z0, 'o + da barra de zoom do editor aumenta o zoom');
        await page.click('#ed-fit');
        afirmar.igual(await page.textContent('#ed-zoom'), z0, 'Ajustar volta ao zoom inicial');
        afirmar.semErros(erros);
        await page.close();
    }
};

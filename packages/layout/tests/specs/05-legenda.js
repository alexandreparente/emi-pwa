const { abrir, esperarRender, afirmar } = require('../lib');

module.exports = {
    nome: 'Legenda: opção "Exibir na legenda" e espaçamento entre itens',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        const itens = () => page.evaluate(() => [...document.querySelectorAll('#report-pages .lg-i span')].map(e => e.textContent));
        const antes = await itens();
        afirmar.ok(antes.length >= 1, 'a camada deve aparecer na legenda por padrão');
        await page.evaluate(() => document.querySelector('#lista-arquivos .camada-item:not(.is-fixa) [data-acao="editar"]').click());
        await page.waitForSelector('#camada-legenda', { state: 'visible' });
        afirmar.ok(await page.evaluate(() => document.getElementById('camada-legenda').checked), '"Exibir na legenda" deve vir marcado');
        await page.click('label[for="camada-legenda"]');
        await page.evaluate(() => document.getElementById('camada-salvar').click());
        await esperarRender(page, 2000);
        afirmar.igual((await itens()).length, antes.length - 1, 'itens na legenda após desmarcar');
        afirmar.igual(await page.evaluate(() => window.__emilayout.st.arquivos[0].legenda), false, 'estado `legenda`');
        // espaçamento entre itens (props.espacamento, mm) é aplicado como row-gap
        await page.evaluate(() => { window.__emilayout.st.modelo.blocos.filter(b => b.tipo === 'legenda').forEach(b => { b.props.espacamento = 5; }); window.__emilayout.render(); });
        await esperarRender(page);
        const gap = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#report-pages .lg-g')).rowGap));
        afirmar.perto(gap, 5 * 96 / 25.4, 0.5, 'row-gap com espacamento = 5 mm');
        afirmar.semErros(erros);
        await page.close();
    }
};

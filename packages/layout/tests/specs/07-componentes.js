const { abrir, afirmar } = require('../lib');

module.exports = {
    nome: 'Componentes: campo numérico (spins), tooltip e select do DS',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        const n = await page.evaluate(() => ({ numeros: document.querySelectorAll('input[type=number]').length, envolvidos: document.querySelectorAll('.numero-campo').length }));
        afirmar.ok(n.numeros > 0 && n.numeros === n.envolvidos, `todo input numérico deve usar o componente numero: ${JSON.stringify(n)}`);
        const antes = +(await page.inputValue('#stac-max'));
        await page.locator('#stac-max').scrollIntoViewIfNeeded();
        await page.locator('#stac-max').locator('xpath=..').locator('.numero-mais').click();
        afirmar.igual(+(await page.inputValue('#stac-max')), antes + 1, 'spin "+" do campo numérico');
        await page.locator('#stac-max').locator('xpath=..').locator('.numero-menos').click();
        afirmar.igual(+(await page.inputValue('#stac-max')), antes, 'spin "−" do campo numérico');
        // tooltip: texto preto sobre fundo branco (só com Configurações > Geral > Habilitar dicas, desmarcada por padrão: spec 111)
        await page.evaluate(() => { window.__emilayout.st.dicas = true; });
        await page.hover('[title="Guia de uso (F1)"]');
        await page.waitForSelector('.dica-tooltip:not([hidden])', { timeout: 3000 });
        const c = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.dica-tooltip')); return [s.color, s.backgroundColor]; });
        afirmar.igual(c, ['rgb(0, 0, 0)', 'rgb(255, 255, 255)'], 'cores do tooltip');
        // select do DS: o <select> nativo segue sendo a fonte de verdade
        await page.evaluate(() => { const s = document.getElementById('tema'); s.value = 'sei-padrao'; s.dispatchEvent(new Event('change', { bubbles: true })); });
        await page.waitForTimeout(300);
        afirmar.ok(await page.evaluate(() => /Faixas Cinza/i.test(document.getElementById('tema').closest('.select-field, .br-select').textContent)), 'o br-select deve refletir o valor do <select>');
        afirmar.semErros(erros);
        await page.close();
    }
};

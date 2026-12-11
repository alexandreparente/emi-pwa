const { abrir, afirmar } = require('../lib');

/* Dicas (tooltip.js, F2c C11), nos 3 aplicativos: em tela grande, o nome do botão só aparece com Configurações > Geral >
 * Habilitar dicas, que vem desmarcada; em tela pequena (até 991,98 px) nenhuma dica aparece, nem com a opção marcada,
 * nem a de data-dica-sempre (GPS do EMIMap). Usa o botão Ajuda do cabeçalho, que existe nos três. */
module.exports = {
    nome: 'Dicas: só com Habilitar dicas (desmarcada por padrão) e nunca em tela pequena',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { largura: 1440, altura: 900 });
        const dica = () => page.evaluate(() => { const d = document.querySelector('.dica-tooltip'); return d && !d.hidden ? d.textContent : ''; });
        const passar = async (sel) => { await page.mouse.move(0, 0); await page.waitForTimeout(100); await page.hover(sel); await page.waitForTimeout(600); const t = await dica(); await page.mouse.move(0, 0); return t; };

        afirmar.ok(!(await page.isChecked('#pref-dicas')), 'Habilitar dicas vem desmarcada');
        afirmar.igual(await passar('#help-btn'), '', 'tela grande, desmarcada: sem a dica do botão');

        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('label[for="pref-dicas"]');
        await page.click('#settings-close');
        await page.waitForTimeout(200);
        afirmar.ok(/Guia de uso/.test(await passar('#help-btn')), 'tela grande, marcada: a dica do botão aparece');

        await page.setViewportSize({ width: 800, height: 900 });
        await page.waitForTimeout(300);
        afirmar.igual(await passar('#help-btn'), '', 'tela pequena, marcada: sem dica');
        if (await page.$('.gps-chave')) {
            await page.evaluate(() => document.querySelector('.gps-chave').scrollIntoView());
            if (await page.isVisible('.gps-chave')) afirmar.igual(await passar('.gps-chave'), '', 'tela pequena: nem a dica do GPS (data-dica-sempre)');
        }
        await page.close();
        afirmar.semErros(erros);
    }
};

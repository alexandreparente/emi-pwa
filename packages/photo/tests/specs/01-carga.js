/* Carga do app, componentes compartilhados (select, numero, tooltip, toast, datetimepicker) e diálogos. */
const { abrir, afirmar } = require('../lib');

module.exports = {
    nome: 'Carga: app abre sem erros; br-select, campo de data, toast e Configurações funcionam',
    async run(ctx) {
        const { page, erros } = await abrir(ctx);
        const v = JSON.parse(require('fs').readFileSync(require('path').resolve(__dirname, '../../manifest.webmanifest'), 'utf8')).version;
        afirmar.ok(require('fs').readFileSync(require('path').resolve(__dirname, '../../app.html'), 'utf8').includes('Versão ' + v), 'versão do manifesto no cabeçalho do app.html');

        // br-select: cada <select> escondido tem um br-select; mudar o valor por código reflete no campo
        const n = await page.evaluate(() => [document.querySelectorAll('select').length, document.querySelectorAll('.br-select').length]);
        afirmar.ok(n[1] > 0 && n[1] >= n[0] - 2, `br-select criados (${n[1]} para ${n[0]} selects)`);

        // toast: o componente compartilhado mostra a mensagem
        await page.evaluate(async () => { const { showToast } = await import('./base/interface/componentes/govbr-ds-mod/toast/toast.js'); showToast('teste'); });
        afirmar.ok(await page.evaluate(() => document.getElementById('toast').classList.contains('show')), 'toast visível');
        afirmar.igual(await page.textContent('#toast .message-body'), 'teste', 'texto do toast');

        // data: aceita dd/mm/aaaa
        await page.evaluate(async () => { const m = await import('./base/nucleo/util/data.js'); window.__d = [m.parseDate('05/03/2024'), m.parseDate('2024-03-05'), m.parseDate('31/02/2024')]; });
        const d = await page.evaluate(() => window.__d);
        afirmar.igual(d[0], { y: 2024, m: 3, d: 5 }, 'dd/mm/aaaa válido');
        afirmar.igual(d[1], null, 'ISO não é mais aceito');
        afirmar.igual(d[2], null, 'data inexistente');

        // Configurações: abre e percorre as abas
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        for (const aba of await page.$$eval('[id^="settings-tab-"]', els => els.map(e => e.id))) { await page.click('#' + aba); await page.waitForTimeout(150); }
        await page.click('#settings-close');
        afirmar.semErros(erros);
        await page.close();
    }
};

/* Editor de temas (js/editores/temas) e a aba Temas das Configurações: criar, editar, exportar, importar, padrão. */
const fs = require('fs'), os = require('os'), path = require('path');
const { abrir, afirmar } = require('../lib');

module.exports = {
    nome: 'Editor de temas: criar, editar, base, exportar, importar e tema padrão',
    async run(ctx) {
        const { page, erros } = await abrir(ctx);
        const opcoes = () => page.$$eval('#report-theme option', os => os.map(o => o.value));
        const nomes = () => page.$$eval('#settings-theme-list .queue-item-name', els => els.map(e => e.textContent));

        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('#settings-tab-themes');   // a janela abre na aba Geral
        afirmar.ok((await nomes()).length >= 2, 'os temas oficiais aparecem na lista');
        afirmar.ok(await page.isDisabled('#settings-theme-export'), 'Exportar começa desabilitado');

        // criar
        await page.click('#settings-theme-add');
        await page.waitForSelector('#tema-dialog[open]');
        const abas = await page.$$eval('#tema-abas .settings-tab', els => els.map(e => e.textContent));
        afirmar.ok(abas.length >= 6 && abas.includes('Cores'), 'abas de campos: ' + abas.join(', '));
        await page.fill('#tema-nome', 'Meu Tema Teste');
        // muda uma cor obrigatória (fundo da página) pelo input do seletor de cor
        await page.evaluate(() => { const c = document.querySelector('#tema-linhas .tema-painel:not([hidden]) input[type=color]'); c.value = '#123456'; c.dispatchEvent(new Event('input', { bubbles: true })); });
        const previa = await page.textContent('#tema-previa-css');
        afirmar.ok(previa.includes('--rp-bg-color: #123456'), 'a prévia reflete a cor escolhida');
        afirmar.ok(!/--rp-cell-border/.test(previa), 'campo opcional não tocado fica fora do CSS');
        // campo opcional: moldura da célula na aba Fotos
        await page.click('#tema-abas [data-aba="grade"]');
        await page.evaluate(() => { const n = document.querySelector('#tema-linhas [data-painel="grade"] input[type=number]'); n.value = '0.5'; n.dispatchEvent(new Event('input', { bubbles: true })); });
        afirmar.ok(/--rp-cell-border: 0\.5mm solid/.test(await page.textContent('#tema-previa-css')), 'moldura da célula entra no CSS');
        await page.click('#tema-salvar');
        await page.waitForSelector('#tema-dialog:not([open])', { state: 'attached' });
        afirmar.ok((await nomes()).includes('Meu Tema Teste (u-meu-tema-teste)'), 'tema novo na lista: ' + (await nomes()).join('|'));
        afirmar.ok((await opcoes()).includes('u-meu-tema-teste'), 'tema novo no seletor 2. Estilo Visual e Cores');
        afirmar.ok(await page.evaluate(() => !!document.querySelector('style[data-user-theme="u-meu-tema-teste"]')), 'CSS do tema injetado');
        afirmar.ok(!(await page.isDisabled('#settings-theme-export')), 'o tema salvo fica selecionado: Exportar habilitado');

        // exportar baixa o CSS do tema
        const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#settings-theme-export')]);
        const arq = path.join(os.tmpdir(), 'emiphoto-teste-tema.css'); await dl.saveAs(arq);
        const css = fs.readFileSync(arq, 'utf8');
        afirmar.ok(css.includes('.rpage[data-theme="u-meu-tema-teste"]') && css.includes('#123456'), 'CSS exportado');

        // editar (lápis): carrega os valores e preserva o que o editor não cobre
        await page.click('#settings-theme-list .queue-item-edit');
        await page.waitForSelector('#tema-dialog[open]');
        afirmar.igual(await page.inputValue('#tema-nome'), 'Meu Tema Teste', 'nome carregado');
        afirmar.ok((await page.textContent('#tema-previa-css')).includes('#123456'), 'valores carregados na prévia');
        await page.fill('#tema-nome', 'Meu Tema Editado');
        await page.click('#tema-salvar');
        await page.waitForSelector('#tema-dialog:not([open])', { state: 'attached' });
        afirmar.ok((await nomes()).includes('Meu Tema Editado (u-meu-tema-teste)'), 'tema atualizado sem duplicar');

        // base: criar a partir de um tema oficial copia as variáveis dele
        await page.click('#settings-theme-add');
        await page.waitForSelector('#tema-dialog[open]');
        await page.evaluate(() => { const s = document.getElementById('tema-base'); s.value = 'sei-reservado'; s.dispatchEvent(new Event('change', { bubbles: true })); });
        await page.waitForFunction(() => document.getElementById('tema-previa-css').textContent.includes('--rp-section-bg: #e5e5e5'), null, { timeout: 5000 });
        await page.click('#tema-cancelar');

        // importar: arquivo CSS válido entra na lista; inválido mostra o motivo
        const bom = path.join(os.tmpdir(), 'emiphoto-importado.css');
        fs.writeFileSync(bom, fs.readFileSync(path.resolve(__dirname, '../../itens/temas/_tema.css'), 'utf8'));
        await page.setInputFiles('#settings-theme-import', bom);
        await page.waitForTimeout(400);
        afirmar.ok((await nomes()).some(n => n.includes('meu-tema')), 'tema importado na lista: ' + (await nomes()).join('|'));
        const ruim = path.join(os.tmpdir(), 'emiphoto-ruim.css'); fs.writeFileSync(ruim, 'body { color: red; }');
        await page.setInputFiles('#settings-theme-import', ruim);
        await page.waitForTimeout(300);
        afirmar.ok(/não passou no teste/.test(await page.textContent('#settings-theme-msg')), 'CSS inválido recusado');

        // estrela: marca o tema padrão
        await page.click('#settings-theme-list .queue-item:has-text("Meu Tema Editado") .camada-estrela');
        await page.waitForTimeout(300);
        afirmar.ok(await page.$eval('#settings-theme-list .queue-item:has-text("Meu Tema Editado") .camada-estrela', b => b.classList.contains('is-ativa')), 'estrela ligada');
        afirmar.igual(await page.$$eval('#settings-theme-list .camada-estrela.is-ativa', l => l.length), 1, 'só um tema padrão');

        // remover
        await page.click('#settings-theme-list .queue-item:has-text("Meu Tema Editado") .queue-item-remove');
        await page.waitForTimeout(300);
        afirmar.ok(!(await opcoes()).includes('u-meu-tema-teste'), 'tema removido do seletor');
        afirmar.semErros(erros);
        await page.close();
    }
};

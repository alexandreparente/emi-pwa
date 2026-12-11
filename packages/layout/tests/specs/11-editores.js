const { abrir, esperarRender, escolher, afirmar } = require('../lib');

/* Os dois editores (modelos e temas) devem usar os mesmos componentes do DS do resto da aplicação:
 * br-select (e não <select> nativo), br-input, br-checkbox, campo numérico e seletor de cor. */
const inventario = (page, seletor) => page.evaluate((sel) => {
    const d = document.querySelector(sel), q = (s) => d.querySelectorAll(s).length;
    return {
        selectsNativosVisiveis: [...d.querySelectorAll('select')].filter(s => !s.hidden && !s.closest('[hidden]')).length,
        brSelect: q('.br-select'),
        numeroSemComponente: [...d.querySelectorAll('input[type=number]')].filter(i => !i.closest('.numero-campo')).length,
        corSemComponente: [...d.querySelectorAll('input[type=color]')].filter(i => !i.classList.contains('br-cor')).length,
        checkboxSemDS: [...d.querySelectorAll('input[type=checkbox]')].filter(i => !i.closest('.br-checkbox')).length,
        textoSemDS: [...d.querySelectorAll('input[type=text]')].filter(i => !i.closest('.br-input') && !i.closest('.br-select')).length
    };
}, seletor);

module.exports = {
    nome: 'Editores de modelos e de temas: componentes do DS e fluxo de criar/editar tema',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        page.on('dialog', d => d.accept());   // confirmação ao fechar o editor de modelos com alterações
        // ---- editor de modelos
        await page.click('#settings-btn');
        await page.click('#settings-tab-modelos');
        await page.click('#settings-modelos-add');
        await page.waitForSelector('#ed-lista', { state: 'visible' });
        let inv = await inventario(page, '#editor-layout');
        afirmar.igual(inv.selectsNativosVisiveis, 0, 'select nativo visível no editor de modelos');
        afirmar.ok(inv.brSelect >= 3, `br-select no editor de modelos: ${inv.brSelect}`);   // A partir do modelo, Formato, Orientação
        afirmar.igual([inv.numeroSemComponente, inv.checkboxSemDS, inv.textoSemDS], [0, 0, 0], 'campos fora do DS no editor de modelos');
        // trocar a orientação pelo br-select altera o modelo
        await page.evaluate(() => { const s = document.getElementById('pg-ori'); s.value = 'paisagem'; s.dispatchEvent(new Event('change', { bubbles: true })); });
        await page.waitForTimeout(300);
        afirmar.ok(await page.evaluate(() => /297×210/.test(document.getElementById('ed-lista').textContent)), 'a orientação paisagem (br-select) deve atualizar a página do modelo');
        // teclado: as linhas das listas de páginas e de blocos recebem o Tab; Enter ou Espaço seleciona e o foco fica na linha
        await page.fill('#ed-pag-nome', 'Anexo'); await page.click('#ed-pag-add'); await page.waitForTimeout(200);
        const tecla = (sel, k) => page.evaluate(([q, key]) => { const e = document.querySelector(q); e.focus(); e.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); }, [sel, k]);
        const pags = () => page.evaluate(() => [...document.querySelectorAll('#ed-pags tr[data-id]')].map(t => ({ tab: t.tabIndex, atual: t.getAttribute('aria-current') === 'true', foco: document.activeElement === t })));
        let ps = await pags();
        afirmar.ok(ps.length >= 2 && ps.every(p => p.tab === 0), 'linhas da lista de páginas recebem o Tab: ' + JSON.stringify(ps));
        const naoAtual = ps.findIndex(p => !p.atual);
        await tecla(`#ed-pags tr[data-id]:nth-child(${naoAtual + 1})`, 'Enter'); await page.waitForTimeout(200);
        ps = await pags();
        afirmar.ok(ps[naoAtual].atual && ps[naoAtual].foco, 'Enter na linha da página: ela vira a atual e o foco fica nela: ' + JSON.stringify(ps));
        await tecla('#ed-lista .ed-li.pagina', ' '); await page.waitForTimeout(200);
        afirmar.ok(await page.evaluate(() => { const li = document.querySelector('#ed-lista .ed-li.pagina'); return li.tabIndex === 0 && li.getAttribute('aria-current') === 'true' && document.activeElement === li; }), 'Espaço no item Página da lista de blocos: selecionado e com o foco');
        await page.keyboard.press('Escape'); await page.waitForTimeout(300);
        // ---- editor de temas: criar, aparecer no seletor de temas, editar
        await page.click('#settings-tab-themes');
        await page.click('#settings-theme-add');
        await page.waitForSelector('#tema-nome', { state: 'visible' });
        inv = await inventario(page, '#tema-dialog');
        afirmar.igual(inv.selectsNativosVisiveis, 0, 'select nativo visível no editor de temas');
        afirmar.ok(inv.brSelect >= 10, `br-select no editor de temas: ${inv.brSelect}`);
        afirmar.igual([inv.numeroSemComponente, inv.corSemComponente, inv.checkboxSemDS, inv.textoSemDS], [0, 0, 0, 0], 'campos fora do DS no editor de temas');
        await page.click('#tema-salvar');
        afirmar.ok(/Informe o nome/.test(await page.textContent('#tema-msg')), 'nome obrigatório');
        await page.fill('#tema-nome', 'Tema de teste');
        // mudar a cor do fundo da página: a prévia acompanha
        await page.evaluate(() => { const c = [...document.querySelectorAll('#tema-linhas .tema-linha')].find(l => /--rp-page-bg/.test(l.textContent)).querySelector('input[type=color]'); c.value = '#ffeecc'; c.dispatchEvent(new Event('input', { bubbles: true })); });
        afirmar.ok(/#ffeecc/i.test(await page.textContent('#tema-previa-css')), 'a prévia deve refletir a cor escolhida');
        // linhas da tabela: --rp-table-border (grade) e --rp-cell-border (moldura de cada célula) são independentes
        await page.click('#tema-abas [data-aba="tabela"]');
        const largura = (variavel, v) => page.evaluate(([nome, valor]) => {
            const n = [...document.querySelectorAll('#tema-linhas .tema-linha')].find(l => l.querySelector('.tema-var').textContent === nome).querySelector('input[type=number]');
            if (valor !== undefined) { n.value = valor; n.dispatchEvent(new Event('input', { bubbles: true })); }
            return n.value;
        }, [variavel, v]);
        const css = () => page.textContent('#tema-previa-css');
        afirmar.igual(Number(await largura('--rp-cell-border')), 0, 'moldura da célula ainda não definida aparece como 0, não como um valor inventado');
        await largura('--rp-table-border', '0');
        afirmar.ok(/--rp-table-border: 0 solid transparent/.test(await css()), 'linhas da tabela em 0 = sem linhas (explícito)');
        await largura('--rp-table-border', '0.2'); await largura('--rp-cell-border', '0.2'); await largura('--rp-cell-border', '0');
        afirmar.ok(/--rp-table-border: 0\.2mm solid/.test(await css()) && !/--rp-cell-border/.test(await css()), 'moldura da célula em 0 sai do CSS e não apaga as linhas da tabela');
        await largura('--rp-cell-border', '0.2');
        afirmar.ok(/--rp-cell-border: 0\.2mm solid/.test(await css()), 'moldura da célula com valor entra no CSS');
        await largura('--rp-cell-border', '0');
        await page.click('#tema-abas [data-aba="geral"]');
        await page.click('#tema-salvar');
        await page.waitForFunction(() => !document.getElementById('tema-dialog').open, null, { timeout: 5000 });
        const salvo = await page.evaluate(() => window.__emilayout && [...document.getElementById('tema').options].map(o => o.textContent));
        afirmar.ok((salvo || []).some(t => /Tema de teste/.test(t)), 'o tema criado deve aparecer no seletor de temas: ' + JSON.stringify(salvo));
        // reabrir para editar (item na lista de Temas)
        await page.evaluate(() => document.querySelector('#settings-theme-list [data-acao="editar"], #settings-theme-list .queue-item-edit')?.click());
        await page.waitForTimeout(500);
        afirmar.ok(await page.evaluate(() => document.getElementById('tema-dialog').open), 'editar tema deve abrir o editor');
        afirmar.igual(await page.inputValue('#tema-nome'), 'Tema de teste', 'nome do tema ao editar');
        afirmar.ok(await page.evaluate(() => document.getElementById('tema-base-campo').hidden), '"A partir do modelo" só aparece em tema novo');
        afirmar.semErros(erros);
        await page.close();
    }
};

const fs = require('fs'), path = require('path');
const { abrir, afirmar, RAIZ } = require('../lib');

/* Janela de Configurações (editores/configuracoes/: janela, item-lista, edicao): abas, lista com contador, edição ao clicar
 * no item (Adicionar vira Atualizar, aparece Cancelar), remover e recomeçar do zero ao fechar e abrir. Usa a aba de responsáveis. */
const CFG = { campo: 'settings-person-name', add: 'settings-people-add', lista: 'settings-people-list', cont: 'settings-people-count', cancelar: 'settings-people-cancel' };
/* a aba de abertura é a primeira de cada aplicativo */

module.exports = {
    nome: 'Janela de Configurações: abas, lista, edição (Adicionar/Atualizar/Cancelar) e remover',
    async run(ctx) {
        if (!fs.readFileSync(path.join(RAIZ, 'js/ui/configuracoes/configuracoes-abas.js'), 'utf8').includes("id: 'people'")) return;   // aplicativo sem a aba Equipe (EMIMap)
        const { page, erros } = await abrir(ctx, {});
        const cfg = { ...CFG, aba: 'people', abaInicial: await page.evaluate(() => document.querySelector('.settings-tab').id.replace('settings-tab-', '')) };
        await page.click('#settings-btn');
        await page.waitForFunction(() => document.getElementById('settings-dialog').open);
        const aba = (id) => page.evaluate(i => ({ sel: document.getElementById('settings-tab-' + i).getAttribute('aria-selected'), oculto: document.getElementById('settings-panel-' + i).hidden }), id);
        afirmar.igual(await aba(cfg.abaInicial), { sel: 'true', oculto: false }, 'abre na aba inicial');
        await page.click('#settings-tab-' + cfg.aba);
        afirmar.igual(await aba(cfg.aba), { sel: 'true', oculto: false }, 'aba escolhida fica visível');
        afirmar.igual(await aba(cfg.abaInicial), { sel: 'false', oculto: true }, 'a anterior some');

        const cont = () => page.textContent('#' + cfg.cont);
        const n0 = Number(/\((\d+)\)/.exec(await cont())[1]);
        await page.fill('#' + cfg.campo, 'Ana Teste');
        await page.click('#' + cfg.add);
        await page.waitForFunction(([c, n]) => document.getElementById(c).textContent.includes('(' + (n + 1) + ')'), [cfg.cont, n0]);
        const itens = page.locator('#' + cfg.lista + ' .queue-item:not(.is-fixed)');
        afirmar.igual(await itens.count(), 1, 'um item do usuário na lista');

        const abrirItem = () => itens.first().locator('.queue-item-edit').click();   // o lápis abre o item no formulário
        await abrirItem();
        afirmar.igual(await page.textContent('#' + cfg.add), 'Atualizar', 'em edição o botão vira Atualizar');
        afirmar.ok(await page.isVisible('#' + cfg.cancelar), 'Cancelar aparece');
        afirmar.igual(await page.inputValue('#' + cfg.campo), 'Ana Teste', 'o formulário recebe o item');
        await page.click('#' + cfg.cancelar);
        afirmar.igual(await page.textContent('#' + cfg.add), 'Adicionar', 'Cancelar volta a Adicionar');
        afirmar.igual(await page.inputValue('#' + cfg.campo), '', 'e limpa o formulário');

        await abrirItem();
        await page.click('#settings-close');
        await page.waitForFunction(() => !document.getElementById('settings-dialog').open);
        await page.click('#settings-btn');
        await page.click('#settings-tab-' + cfg.aba);
        afirmar.igual(await page.textContent('#' + cfg.add), 'Adicionar', 'fechar cancela a edição aberta');

        await itens.first().locator('.queue-item-remove').click();
        await page.waitForFunction(([c, n]) => document.getElementById(c).textContent.includes('(' + n + ')'), [cfg.cont, n0]);
        afirmar.igual(await itens.count(), 0, 'remover tira o item');
        afirmar.semErros(erros);
        await page.close();
    }
};

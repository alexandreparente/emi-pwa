/* Janela de Configurações (js/ui/configuracoes/): adicionar, editar, cancelar e remover itens do usuário. */
const { abrir, afirmar } = require('../lib');

module.exports = {
    nome: 'Configurações: adicionar, editar, cancelar e remover responsável, cargo e timbre',
    async run(ctx) {
        const { page, erros } = await abrir(ctx);
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        const itens = (lista) => page.$$eval('#' + lista + ' .queue-item:not(.is-fixed) .queue-item-name', els => els.map(e => e.textContent));

        // responsável
        await page.click('#settings-tab-people');
        await page.fill('#settings-person-name', 'Maria Teste');
        await page.click('#settings-people-add');
        await page.waitForTimeout(300);
        afirmar.igual(await itens('settings-people-list'), ['Maria Teste'], 'responsável adicionado');
        afirmar.ok(/adicionado/.test(await page.textContent('#settings-people-msg')), 'mensagem de adicionado');

        // editar: clique no item abre no formulário e o botão vira Atualizar
        await page.click('#settings-people-list .queue-item:not(.is-fixed) .queue-item-edit');
        afirmar.igual(await page.inputValue('#settings-person-name'), 'Maria Teste', 'formulário preenchido');
        afirmar.igual(await page.textContent('#settings-people-add'), 'Atualizar', 'botão Atualizar');
        await page.fill('#settings-person-name', 'Maria Souza');
        await page.click('#settings-people-add');
        await page.waitForTimeout(300);
        afirmar.igual(await itens('settings-people-list'), ['Maria Souza'], 'atualizado sem duplicar');
        afirmar.igual(await page.textContent('#settings-people-add'), 'Adicionar', 'volta a Adicionar');

        // cancelar a edição
        await page.click('#settings-people-list .queue-item:not(.is-fixed) .queue-item-edit');
        await page.click('#settings-people-cancel');
        afirmar.igual(await page.inputValue('#settings-person-name'), '', 'formulário limpo ao cancelar');

        // remover
        await page.click('#settings-people-list .queue-item-remove');
        await page.waitForTimeout(300);
        afirmar.igual(await itens('settings-people-list'), [], 'responsável removido');

        // cargo e timbre
        await page.click('#settings-tab-roles');
        await page.fill('#settings-role-name', 'Cargo de Teste');
        await page.click('#settings-roles-add');
        await page.waitForTimeout(300);
        afirmar.igual(await itens('settings-roles-list'), ['Cargo de Teste'], 'cargo adicionado');
        await page.click('#settings-tab-timbres');
        await page.fill('#settings-timbre-name', 'Timbre T');
        await page.fill('#settings-timbre-text', 'Linha 1\nLinha 2');
        await page.click('#settings-timbres-add');
        await page.waitForTimeout(300);
        afirmar.igual(await itens('settings-timbres-list'), ['Timbre T'], 'timbre adicionado');

        await page.click('#settings-close');
        afirmar.semErros(erros);
        await page.close();
    }
};

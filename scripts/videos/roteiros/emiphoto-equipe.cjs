const fotos = require('../dados/fotos.cjs');
const { logotipo } = require('../dados/logotipos.cjs');
module.exports = {
    app: 'photo', titulo: 'Cadastrar um timbre e uma pessoa da equipe', pagina: 'emiphoto/configuracoes.html#pessoas',
    resultado: 'timbre e nome cadastrados, e o timbre no relatório',
    async preparar(G) { await G.page.setInputFiles('#files-upload', fotos); await G.espera(1500); await logotipo(G, 'EMIPhoto'); await G.js('#rp-zoom-reset'); await G.folha(0, 10); await G.espera(2500); },
    async gravar(G) {
        await G.legenda('1. Em Configurações, abra Timbres'); await G.clicar('#settings-btn', 600); await G.clicar('#settings-tab-timbres', 500);
        await G.legenda('2. Dê o nome, digite o texto e adicione'); await G.clicar('#settings-timbre-name', 450); await G.digitar('#settings-timbre-name', 'Divisão');
        await G.clicar('#settings-timbre-text', 400); await G.digitar('#settings-timbre-text', 'Minha Instituição'); await G.clicar('#settings-timbres-add', 450);
        await G.legenda('3. Em Equipe, adicione o nome'); await G.clicar('#settings-tab-people', 500); await G.clicar('#settings-person-name', 400); await G.digitar('#settings-person-name', 'Maria Exemplo'); await G.clicar('#settings-people-add', 450); await G.espera(300);
        await G.clicar('#settings-close', 500);
        await G.legenda('4. Escolha o timbre em 5. Cabeçalho'); await G.rolar('#timbre-text'); await G.clicar('#timbre-text ~ button', 500); await G.clicar('#timbre-text-list :text("Divisão")', 450); await G.espera(300);
        await G.legenda('Pronto: a equipe também aparece em 8. Responsável'); await G.espera(1700);
    },
    conferir: G => G.page.evaluate(() => /Minha Instituição/.test(document.querySelector('.rpage').textContent) ? null : 'sem o timbre')
};

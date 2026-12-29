const { conjunto } = require('../dados/layout.cjs');
const { logotipo } = require('../dados/logotipos.cjs');
module.exports = {
    app: 'layout', titulo: 'Preencher o título e os dados', pagina: 'emilayout/textos.html#cabecalho',
    resultado: 'título CARTA-IMAGEM e o dado Nome no layout',
    async preparar(G) {
        await G.page.setInputFiles('#arquivo', conjunto()); await G.espera(1500); await logotipo(G, 'EMILayout'); await G.valor('timbre-text', 'Minha Instituição\nMinha Diretoria\nMinha Divisão'); await G.espera(2500);
        await G.js('#rp-zoom-reset'); await G.page.evaluate(() => document.querySelector('#titulo').scrollIntoView({ block: 'center' })); await G.espera(3500);
    },
    async gravar(G) {
        const tecla = () => G.page.keyboard.press('Tab');
        await G.legenda('1. Em 6. Cabeçalho, digite o título'); await G.clicar('#titulo', 700); await G.digitar('#titulo', 'CARTA-IMAGEM'); await G.espera(700);
        await G.legenda('2. Em 7. Dados, escolha o dado'); await G.rolar('#dado-valor'); await G.clicar('#dado-rotulo', 700); await G.digitar('#dado-rotulo', 'Nome'); await tecla();
        await G.legenda('3. Preencha o valor'); await G.clicar('#dado-valor', 500); await G.digitar('#dado-valor', 'Área de estudo'); await tecla();
        await G.legenda('4. Clique em Adicionar'); await G.clicar('#dado-add', 600);
        await G.legenda('Pronto: o dado aparece no layout'); await G.page.evaluate(() => document.querySelector('.rpage').scrollIntoView({ behavior: 'smooth', block: 'center' })); await G.espera(2800);
    },
    conferir: G => G.page.evaluate(() => /CARTA-IMAGEM/.test(document.querySelector('.rpage').textContent) ? null : 'sem o título')
};

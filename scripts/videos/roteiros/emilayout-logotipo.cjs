const { conjunto } = require('../dados/layout.cjs');
const { galeria, ladrilho } = require('../dados/logotipos.cjs');
module.exports = {
    app: 'layout', titulo: 'Pôr um logotipo', pagina: 'emilayout/textos.html#logotipo',
    resultado: 'o logotipo escolhido na galeria aparece no cabeçalho',
    async preparar(G) {
        await galeria(G); await G.page.setInputFiles('#arquivo', conjunto()); await G.valor('modelo', 'a4-retrato-1-imagem'); await G.espera(3000); await G.js('#rp-zoom-reset');
        await G.page.evaluate(() => document.querySelector('#logo-gallery-btn').scrollIntoView({ block: 'center' })); await G.espera(1500);
    },
    async gravar(G) {
        await G.legenda('1. Clique em Galeria de logotipos'); await G.clicar('#logo-gallery-btn', 700); await G.espera(900);
        await G.legenda('2. Escolha o logotipo'); await G.clicar(ladrilho('EMILayout'), 700); await G.espera(600);
        await G.page.evaluate(() => { const d = document.getElementById('logo-gallery'); if (d.open) document.getElementById('logo-gallery-close').click(); });
        await G.legenda('3. Clique em Adicionar logomarca'); await G.clicar('#logo-add-btn', 700); await G.espera(700);
        await G.legenda('Pronto: o logotipo entrou no cabeçalho'); await G.ir([760, 330], 700); await G.espera(2300);
    },
    conferir: G => G.page.evaluate(() => /\(1\)/.test(document.getElementById('logo-count-label').textContent) ? null : 'sem logotipo na lista')
};

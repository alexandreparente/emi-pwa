const { conjunto } = require('../dados/layout.cjs');
module.exports = {
    app: 'layout', titulo: 'Mudar as decorações do mapa', pagina: 'emilayout/decoracoes.html#norte',
    resultado: 'outra seta de norte, escala dupla, grade em cruz e moldura náutica',
    async preparar(G) {
        await G.page.setInputFiles('#arquivo', conjunto()); await G.valor('modelo', 'a4-retrato-1-imagem'); await G.espera(3000); await G.js('#rp-zoom-reset');
        await G.page.evaluate(() => document.querySelector('#norte-gallery-btn').scrollIntoView({ block: 'center' })); await G.espera(1200);
    },
    async gravar(G) {
        await G.legenda('1. Clique em Galeria de setas e escolha uma'); await G.clicar('#norte-gallery-btn', 700); await G.espera(300); await G.clicar('#norte-gallery .gallery-tile:nth-child(5)', 600); await G.espera(300);
        await G.page.evaluate(() => { const d = document.querySelector('#norte-gallery'); if (d.open) document.querySelector('#norte-gallery-close').click(); });
        await G.legenda('2. Escolha a escala gráfica'); await G.rolar('#escala-modelo'); await G.escolher('escala-modelo', 'dupla');
        await G.legenda('3. Escolha a grade'); await G.rolar('#deco-grade'); await G.escolher('deco-grade', 'cruz');
        await G.legenda('4. Escolha a moldura'); await G.escolher('deco-moldura', 'nautica');
        await G.legenda('Pronto: a folha mudou na hora'); await G.ir([760, 330], 700); await G.espera(2200);
    },
    conferir: G => G.page.evaluate(() => ['escala-modelo', 'deco-grade', 'deco-moldura'].map(i => document.getElementById(i).value).join() === 'dupla,cruz,nautica' && !/Seta 01|Clássica/.test(document.getElementById('norte-name').textContent) ? null : document.getElementById('norte-name').textContent)
};

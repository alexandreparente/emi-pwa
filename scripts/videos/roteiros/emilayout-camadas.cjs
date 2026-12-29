const { conjunto } = require('../dados/layout.cjs');
module.exports = {
    app: 'layout', titulo: 'Montar um layout', pagina: 'emilayout/index.html#inicio',
    resultado: 'layout A4 retrato com a área, a escala e a localização',
    preparar: G => G.espera(1500),
    async gravar(G) {
        await G.legenda('1. Carregue os arquivos das camadas'); await G.arquivo('label[for="arquivo"], .drop-btn:has(#arquivo)', conjunto()); await G.espera(1700);
        await G.rolar('#tema'); await G.legenda('2. Escolha o tema'); await G.escolher('tema', 'secoes-marcadas-petroleo'); await G.espera(400);
        await G.rolar('#modelo'); await G.legenda('3. Escolha o modelo de layout'); await G.escolher('modelo', 'a4-retrato-1-imagem'); await G.espera(600);
        await G.legenda('Pronto: escala, localização e legenda automáticas'); await G.clicar('#rp-zoom-reset', 700); await G.espera(2200);
    },
    conferir: G => G.page.evaluate(() => document.getElementById('modelo').value === 'a4-retrato-1-imagem' && /Área de estudo/.test(document.querySelector('.rpage').textContent) ? null : 'área fora do layout')
};

const { conjunto } = require('../dados/layout.cjs');
module.exports = {
    app: 'layout', titulo: 'Usar um mapa base no layout', pagina: 'emilayout/composicoes.html#xyz',
    resultado: 'OpenStreetMap no mapa 1, com o crédito (precisa de internet)',
    async preparar(G) {
        await G.page.setInputFiles('#arquivo', conjunto()); await G.valor('modelo', 'a4-retrato-1-imagem'); await G.espera(3000); await G.js('#rp-zoom-reset');
        await G.page.evaluate(() => document.querySelector('#img-provedor').closest('.select-field').scrollIntoView({ block: 'center' })); await G.espera(1500);
    },
    async gravar(G) {
        await G.legenda('1. Em 4. Imagens, abra o provedor'); await G.ir('#img-provedor-ds', 700); await G.espera(500);
        await G.legenda('2. Escolha XYZ (mapa base)'); await G.escolher('img-provedor', 'xyz'); await G.espera(500);
        await G.legenda('3. Confira o mapa: OpenStreetMap'); await G.ir('#img-xyz-base-ds', 600); await G.espera(1100);
        await G.legenda('4. Clique em Adicionar'); await G.clicar('#img-xyz-add', 600);
        G.cortar(); await G.page.waitForFunction(() => /imagem carregada/.test(document.body.innerText), null, { timeout: 60000 }); await G.espera(1000); G.voltar();
        await G.legenda('Pronto: o mapa base está no layout'); await G.espera(2500);
    },
    conferir: G => G.page.evaluate(() => /OpenStreetMap/.test(document.querySelector('.rpage').textContent) ? null : 'sem o crédito do mapa base')
};

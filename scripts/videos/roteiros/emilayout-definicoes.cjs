const { conjunto } = require('../dados/layout.cjs');
let salvo;
const { logotipo } = require('../dados/logotipos.cjs');
module.exports = {
    app: 'layout', titulo: 'Salvar e retomar o trabalho', pagina: 'emilayout/pdf.html#definicoes',
    resultado: 'com o aplicativo aberto de novo, o arquivo salvo traz a área e o título',
    async preparar(G) { await G.page.setInputFiles('#arquivo', conjunto()); await G.espera(1500); await logotipo(G, 'EMILayout'); await G.valor('modelo', 'a4-retrato-1-imagem'); await G.valor('titulo', 'CARTA-IMAGEM\nÁrea de estudo'); await G.espera(3000); await G.js('#rp-zoom-reset'); await G.espera(1000); },
    async gravar(G) {
        await G.legenda('1. Clique em Salvar'); const espera = G.page.waitForEvent('download'); await G.clicar('#salvar', 800); salvo = await (await espera).path();
        await G.legenda('Um arquivo .json vai para os downloads'); await G.espera(2000);
        await G.reabrir('2. Outro dia, abra o EMILayout'); await G.espera(1500);
        await G.legenda('3. Clique em Carregar definições salvas'); await G.arquivo('#carregar', [{ name: 'emilayout.json', mimeType: 'application/json', buffer: require('fs').readFileSync(salvo) }]);
        await G.espera(2200); await G.clicar('#rp-zoom-reset', 500);
        await G.legenda('Pronto: o layout voltou como estava'); await G.espera(2400);
    },
    conferir: G => G.page.evaluate(() => /CARTA-IMAGEM/.test(document.querySelector('.rpage').textContent) && document.querySelector('[aria-label="Propriedades da camada Área de estudo"]') ? null : 'sem o título ou sem a área')
};

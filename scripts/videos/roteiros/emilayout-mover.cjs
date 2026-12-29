const { conjunto } = require('../dados/layout.cjs');
const { logotipo } = require('../dados/logotipos.cjs');
const mapa = '.bk-mapa:not(.ph)';
const vista = G => G.page.evaluate(m => document.querySelector(m).innerHTML.length + document.querySelector(m).innerHTML.slice(0, 4000), mapa);
let antes;
module.exports = {
    app: 'layout', titulo: 'Mover o mapa na folha', pagina: 'emilayout/modelo.html#mover',
    resultado: 'o mapa fica em outra posição, na mesma escala',
    async preparar(G) { await G.page.setInputFiles('#arquivo', conjunto()); await G.espera(1500); await logotipo(G, 'EMILayout'); await G.valor('modelo', 'a4-retrato-1-imagem'); await G.espera(3500); await G.js('#rp-zoom-reset'); await G.espera(1200); antes = await vista(G); },
    async gravar(G) {
        await G.legenda('1. Clique no mapa da folha'); await G.clicar(mapa, 700); await G.page.waitForSelector('.mapa-barra'); await G.espera(1000);
        await G.legenda('2. Com a mão, arraste o mapa'); const b = await G.page.locator(mapa).first().boundingBox(), c = [b.x + b.width / 2, b.y + b.height / 2];
        await G.arrastar(c, [c[0] + 55, c[1] + 35]); await G.espera(1400);
        await G.legenda('3. Clique em Salvar'); await G.clicar('.mapa-barra [aria-label="Salvar"]', 700); await G.espera(500);
        await G.legenda('Pronto: a escala continua a mesma'); await G.espera(2600);
    },
    conferir: async G => await G.page.evaluate(() => !!document.querySelector('.mapa-barra')) ? 'barra ainda aberta' : (await vista(G)) === antes ? 'mapa igual ao de antes' : null
};

const fotos = require('../dados/fotos.cjs');
const { logotipo } = require('../dados/logotipos.cjs');
const botao = t => `.mapa-barra [aria-label="${t}"]`;
const quadro = '.rp-ajustavel';
let antes;
const vista = G => G.page.evaluate(() => document.querySelector('.rp-ajustavel').innerHTML.length + ':' + [...document.querySelectorAll('.rp-ajustavel img')].map(i => i.src.slice(-60)).join());
module.exports = {
    app: 'photo', titulo: 'Incluir e ajustar o mapa das fotos', pagina: 'emiphoto/mapas.html#secao',
    resultado: 'página de mapa com a posição numerada das fotos, aproximada e movida na barra do mapa',
    async preparar(G) {
        await G.page.setInputFiles('#files-upload', fotos); await G.espera(1500); await logotipo(G, 'EMIPhoto'); await G.espera(3500); await G.js('#rp-zoom-reset'); await G.espera(1500);
    },
    async gravar(G) {
        await G.legenda('1. Em 7. Mapa de Localização, marque o da seção'); await G.rolar('label[for="report-sec-maps"]'); await G.clicar('label[for="report-sec-maps"]', 700); await G.page.waitForSelector(quadro, { state: 'attached' }); await G.espera(300);
        await G.page.evaluate(() => document.querySelector('.rp-ajustavel').scrollIntoView({ behavior: 'smooth', block: 'center' }));
        await G.espera(2200); antes = await vista(G);
        await G.legenda('2. Clique no mapa do relatório'); await G.clicar(quadro, 700); await G.page.waitForSelector('.mapa-barra'); await G.espera(700);
        await G.legenda('3. Na barra, clique em Afastar'); await G.clicar(botao('Afastar'), 600); await G.espera(1300);
        await G.legenda('4. Com a mão, arraste o mapa'); const b = await G.page.locator(quadro).first().boundingBox(), c = [b.x + b.width * .6, b.y + b.height * .35];
        await G.arrastar(c, [c[0] - 60, c[1] + 40]); await G.espera(700);
        await G.legenda('5. Clique em Salvar'); await G.clicar(botao('Salvar'), 600); await G.espera(500);
        await G.legenda('Pronto: o mapa numera a posição das fotos'); await G.espera(2300);
    },
    conferir: async G => await G.page.evaluate(() => !!document.querySelector('.mapa-barra')) ? 'barra ainda aberta' : (await vista(G)) === antes ? 'mapa igual ao de antes' : null
};

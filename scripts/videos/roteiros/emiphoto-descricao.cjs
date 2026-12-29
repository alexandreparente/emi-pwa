const fotos = require('../dados/fotos.cjs');
const { logotipo } = require('../dados/logotipos.cjs');
module.exports = {
    app: 'photo', titulo: 'Editar a descrição de uma foto', pagina: 'emiphoto/cabecalho.html#editar',
    resultado: 'a descrição da Foto 01 leva o texto digitado',
    async preparar(G) { await G.page.setInputFiles('#files-upload', fotos); await G.espera(1500); await logotipo(G, 'EMIPhoto'); await G.espera(3500); },
    async gravar(G) {
        await G.legenda('1. Na prévia, clique na descrição da foto'); const b = await G.page.locator('.rp-desc > div').first().boundingBox(); await G.clicar([b.x + 60, b.y + b.height / 2], 900); await G.espera(500);
        await G.legenda('2. Digite o texto'); await G.page.keyboard.press('End'); await G.page.keyboard.type(': margem do riacho', { delay: 100 }); await G.espera(600);
        await G.legenda('3. Clique fora para terminar'); await G.clicar([300, 40], 700); await G.espera(800);
        await G.legenda('Pronto: o texto vai para o relatório'); await G.espera(2200);
    },
    conferir: G => G.page.evaluate(() => /Foto 01: margem do riacho/.test(document.querySelector('.rp-desc').textContent) ? null : document.querySelector('.rp-desc').textContent)
};

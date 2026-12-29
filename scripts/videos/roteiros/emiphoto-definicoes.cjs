const fotos = require('../dados/fotos.cjs');
let salvo;
const { logotipo } = require('../dados/logotipos.cjs');
module.exports = {
    app: 'photo', titulo: 'Salvar e retomar o relatório', pagina: 'emiphoto/pdf.html#definicoes',
    resultado: 'com o aplicativo aberto de novo, as fotos e o arquivo salvo trazem o relatório de volta',
    async preparar(G) { await G.page.setInputFiles('#files-upload', fotos); await G.espera(1500); await logotipo(G, 'EMIPhoto'); await G.espera(3000); await G.valor('title-text', 'VISTORIA DE CAMPO'); await G.valor('report-layout', '1x2'); await G.espera(1200); await G.js('#rp-zoom-reset'); await G.espera(800); },
    async gravar(G) {
        await G.legenda('1. Clique em Salvar'); const espera = G.page.waitForEvent('download'); await G.clicar('#report-save-settings-btn', 800); salvo = await (await espera).path();
        await G.legenda('Guarde o arquivo .json junto com as fotos'); await G.espera(2000);
        await G.reabrir('2. Outro dia, abra o EMIPhoto'); await G.espera(1200);
        await G.legenda('3. Selecione as mesmas fotos'); await G.arquivo('.drop-btn:has(#files-upload)', fotos); await G.espera(1900);
        await G.legenda('4. Clique em Carregar definições salvas'); await G.arquivo('#carregar', [{ name: 'emiphoto.json', mimeType: 'application/json', buffer: require('fs').readFileSync(salvo) }]); await G.espera(900);
        await G.legenda('Pronto: o relatório voltou como estava'); await G.clicar('#rp-zoom-reset', 500); await G.espera(2200);
    },
    conferir: G => G.page.evaluate(() => /VISTORIA DE CAMPO/.test(document.querySelector('.rpage').textContent) && document.getElementById('report-layout').value === '1x2' ? null : 'definições não voltaram')
};

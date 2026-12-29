const fs = require('fs'), os = require('os'), path = require('path');
const { conjunto } = require('../dados/layout.cjs');
let pdf, baixado;
module.exports = {
    app: 'layout', titulo: 'Gerar um GeoPDF', pagina: 'emilayout/pdf.html#geopdf',
    resultado: 'arquivo com o final -geopdf.pdf (a janela de impressão do navegador não aparece no vídeo)',
    async preparar(G) {
        await G.page.setInputFiles('#arquivo', conjunto()); await G.valor('modelo', 'a4-retrato-1-imagem'); await G.valor('titulo', 'CARTA-IMAGEM'); await G.espera(3000); await G.js('#rp-zoom-reset'); await G.espera(800);
        pdf = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'layout-')), 'carta-imagem.pdf');
        await G.page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true }); await G.espera(800);
    },
    async gravar(G) {
        await G.legenda('1. Imprima em PDF: margens Nenhuma, escala 100%'); await G.ir('#imprimir, #report-print-btn, .footer-acoes .br-button.primary', 800); await G.espera(1900);
        await G.legenda('2. Clique em GeoPDF'); await G.clicar('#geopdf-abrir', 700); await G.espera(500);
        await G.legenda('3. Escolha o PDF impresso'); await G.arquivo('#geopdf-dialog .drop-btn', [pdf]); await G.espera(1000);
        await G.legenda('4. Clique em Georreferenciar'); const espera = G.page.waitForEvent('download', { timeout: 60000 }); await G.clicar('#geopdf-run', 700); baixado = await espera;
        await G.legenda('Pronto: o GeoPDF está nos downloads'); await G.espera(2400);
    },
    async conferir() { return /-geopdf\.pdf$/.test(baixado.suggestedFilename()) && /\/Measure|\/GEO/.test(fs.readFileSync(await baixado.path(), 'latin1')) ? null : baixado.suggestedFilename(); }
};

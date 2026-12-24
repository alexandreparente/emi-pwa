const fotos = require('../dados/fotos.cjs');
module.exports = {
    app: 'photo', titulo: 'Montar um relatório fotográfico', pagina: 'emiphoto/index.html#inicio',
    resultado: 'relatório com duas fotos por página e o título digitado',
    preparar: G => G.espera(1500),
    async gravar(G) {
        await G.legenda('1. Selecione as fotos'); await G.arquivo('label[for="files-upload"], .drop-btn:has(#files-upload)', fotos); await G.espera(2000);
        await G.rolar('#report-layout'); await G.legenda('2. Escolha as imagens por página'); await G.escolher('report-layout', '1x2'); await G.espera(600);
        await G.rolar('#title-text'); await G.legenda('3. Edite o título'); await G.clicar('#title-text', 600); await G.digitar('#title-text', 'VISTORIA DE CAMPO'); await G.espera(500);
        await G.legenda('4. Imprimir gera o PDF'); await G.ir('#report-print-btn', 700); await G.espera(1900);
    },
    conferir: G => G.page.evaluate(() => /VISTORIA DE CAMPO/.test(document.querySelector('.rpage').textContent) ? null : 'sem o título')
};

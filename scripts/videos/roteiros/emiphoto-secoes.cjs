const fs = require('fs'), os = require('os'), path = require('path');
const fotos = require('../dados/fotos.cjs');
let pasta;
module.exports = {
    app: 'photo', titulo: 'Dividir o relatório em seções', pagina: 'emiphoto/pagina.html#secoes',
    resultado: 'uma seção para cada pasta: Ponto 1 e Ponto 2',
    async preparar(G) {
        pasta = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-')), 'Vistoria');
        fotos.forEach((f, i) => { const d = path.join(pasta, i < 2 ? 'Ponto 1' : 'Ponto 2'); fs.mkdirSync(d, { recursive: true }); fs.copyFileSync(f, path.join(d, path.basename(f))); });
        await G.espera(1000);
    },
    async gravar(G) {
        await G.legenda('1. Selecione a pasta, com uma subpasta por seção'); await G.arquivo('#folder-upload-btn', pasta); await G.espera(2300);
        await G.legenda('2. Marque Exibir títulos de seção'); await G.rolar('label[for="report-titles"]'); if (!await G.page.isChecked('#report-titles')) await G.clicar('label[for="report-titles"]', 700); else await G.ir('label[for="report-titles"]', 700); await G.espera(700);
        await G.legenda('3. Marque Agrupar imagens por subpasta'); if (!await G.page.isChecked('#report-sections')) await G.clicar('label[for="report-sections"]', 600); else await G.ir('label[for="report-sections"]', 600); await G.espera(900);
        await G.legenda('4. Numerar seções põe 1. e 2. nos títulos'); if (!await G.page.isChecked('#report-section-numbers')) await G.clicar('label[for="report-section-numbers"]', 600); else await G.ir('label[for="report-section-numbers"]', 600); await G.espera(900);
        await G.legenda('Pronto: cada pasta é uma seção'); await G.clicar('#rp-zoom-reset', 600);
        await G.espera(900); await G.page.evaluate(() => document.querySelectorAll('.rpage')[1].scrollIntoView({ behavior: 'smooth', block: 'start' })); await G.espera(2200);
    },
    conferir: G => G.page.evaluate(() => { const t = [...document.querySelectorAll('.rp-section')].map(e => e.textContent.trim()); return t.some(x => /1.*Ponto 1/.test(x)) && t.some(x => /2.*Ponto 2/.test(x)) ? null : t; })
};

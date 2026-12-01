const { abrir, esperarRender, escolher, afirmar } = require('../lib');
const fs = require('fs'), path = require('path');

module.exports = {
    nome: 'Modelos: catálogo íntegro e nenhum bloco estoura em nenhum modelo',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'dois-poligonos.kml' });
        const avisos = await page.evaluate(() => document.getElementById('avisos-catalogo').textContent.trim());
        afirmar.igual(avisos, '', 'avisos do catálogo');
        const ids = await page.evaluate(() => [...document.querySelectorAll('#modelo option')].map(o => o.value).filter(Boolean));
        const indice = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../itens/modelos/modelos.json'), 'utf8'));
        const esperados = (Array.isArray(indice) ? indice : indice.modelos || []).map(m => m.id);
        afirmar.ok(esperados.length >= 6, `modelos.json lista só ${esperados.length} modelos`);
        afirmar.igual(esperados.filter(id => !ids.includes(id)), [], 'modelos do índice ausentes no seletor');
        for (const id of ids) {
            await escolher(page, 'modelo', id);
            await esperarRender(page, 1800);
            const r = await page.evaluate(() => ({ estouros: document.querySelectorAll('.estouro').length, paginas: document.querySelectorAll('#report-pages .rpage').length }));
            afirmar.igual(r.estouros, 0, `estouros no modelo ${id}`);
            afirmar.ok(r.paginas >= 1, `modelo ${id} sem páginas`);
        }
        afirmar.semErros(erros);
        await page.close();
    }
};

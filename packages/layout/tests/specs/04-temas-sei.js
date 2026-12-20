const { abrir, esperarRender, escolher, afirmar } = require('../lib');

module.exports = {
    nome: 'Temas SEI: título sem linha inferior e timbre (1ª linha negrito, demais em caixa alta)',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        // a lista oficial de timbres sai vazia (spec 101): o timbre é digitado, como faz o usuário
        await page.fill('#timbre-text', 'Órgão ambiental\nSuperintendência estadual\nEquipe de monitoramento');
        for (const tema of ['sei-padrao', 'sei-reservado']) {
            await escolher(page, 'tema', tema);
            await esperarRender(page);
            const r = await page.evaluate(() => {
                const g = (q) => { const e = document.querySelector('#report-pages .rpage ' + q); return e ? getComputedStyle(e) : null; };
                const h1 = g('.ttl h1'), ttl = g('.ttl'), tb1 = g('.tb1'), tb2 = g('.tb2');
                return {
                    tema: document.querySelector('#report-pages .rpage').dataset.theme,
                    bordaH1: h1 && h1.borderBottomWidth, bordaTtl: ttl && ttl.borderBottomWidth,
                    peso1: tb1 && tb1.fontWeight, caixa2: tb2 && tb2.textTransform
                };
            });
            afirmar.igual(r.tema, tema, 'tema aplicado');
            afirmar.perto(parseFloat(r.bordaH1), 0, 0.01, `${tema}: borda sob o h1`);
            afirmar.perto(parseFloat(r.bordaTtl), 0, 0.01, `${tema}: borda sob o título`);
            afirmar.ok(+r.peso1 >= 700, `${tema}: 1ª linha do timbre deve ser negrito (obtido ${r.peso1})`);
            afirmar.igual(r.caixa2, 'uppercase', `${tema}: demais linhas do timbre em caixa alta`);
        }
        afirmar.semErros(erros);
        await page.close();
    }
};

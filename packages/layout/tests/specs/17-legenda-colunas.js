const { abrir, esperarRender, afirmar } = require('../lib');

module.exports = {
    nome: 'Card 1: Nº de colunas da legenda (valor do modelo, substituição, aviso, desabilitado)',
    async run(ctx) {
        const vazia = (await abrir(ctx)).page;
        afirmar.ok(await vazia.evaluate(() => document.getElementById('legenda-colunas').disabled), 'desabilitado antes de carregar dados vetoriais');
        await vazia.close();
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        const cols = () => page.evaluate(() => { const g = document.querySelector('#report-pages .lg-g'); return g ? (g.style.gridTemplateColumns.match(/repeat\((\d+)/) || [0, 1])[1] * 1 : 0; });
        const modelo = await page.evaluate(() => window.__emilayout.st.modelo.blocos.find(b => b.tipo === 'legenda').props.colunas);
        afirmar.igual(await page.evaluate(() => document.getElementById('legenda-colunas').value), String(modelo), 'o campo mostra o valor do modelo');
        afirmar.igual(await page.evaluate(() => window.__emilayout.st.legendaColunas), null, 'sem substituição até o usuário mexer');
        const outro = modelo === 3 ? 4 : 3;
        await page.evaluate((n) => { const s = document.getElementById('legenda-colunas'); s.value = String(n); s.dispatchEvent(new Event('change', { bubbles: true })); }, outro);
        await esperarRender(page);
        afirmar.igual(await page.evaluate(() => window.__emilayout.st.legendaColunas), outro, 'a escolha grava a substituição');
        afirmar.igual(await cols(), outro, 'a legenda usa a escolha do usuário');
        const def = await page.evaluate(() => JSON.parse(JSON.stringify(window.__emilayout.st.legendaColunas)));
        afirmar.igual(def, outro, 'valor entra nas definições');
        await page.evaluate((n) => { const s = document.getElementById('legenda-colunas'); s.value = String(n); s.dispatchEvent(new Event('change', { bubbles: true })); }, modelo);
        afirmar.igual(await page.evaluate(() => window.__emilayout.st.legendaColunas), null, 'voltar ao valor do modelo desfaz a substituição');
        // aviso de estouro: legenda com 1 coluna e muitos itens num bloco baixo
        await page.evaluate(() => { const b = window.__emilayout.st.modelo.blocos.find(x => x.tipo === 'legenda'); b.h = 4; window.__emilayout.render(); });
        await esperarRender(page);
        afirmar.ok(await page.evaluate(() => !document.getElementById('legenda-colunas-aviso').hidden), 'aviso quando a legenda estoura');
        // modelo sem bloco Legenda: campo desabilitado
        await page.evaluate(() => { const m = window.__emilayout.st.modelo; m.blocos = m.blocos.filter(b => b.tipo !== 'legenda'); window.__emilayout.render(); });
        await esperarRender(page);
        afirmar.ok(await page.evaluate(() => document.getElementById('legenda-colunas').disabled), 'desabilitado sem bloco Legenda');
        afirmar.semErros(erros);
        await page.close();
    }
};

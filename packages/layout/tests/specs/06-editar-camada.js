const { abrir, esperarRender, afirmar } = require('../lib');

module.exports = {
    nome: 'Editar camada: alinhamento dos campos e aplicação da largura do traço',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        await page.evaluate(() => document.querySelector('#lista-arquivos .camada-item:not(.is-fixa) [data-acao="editar"]').click());
        await page.waitForSelector('#camada-nome', { state: 'visible' });
        const caixas = await page.evaluate(() => ['camada-modelo', 'camada-nome', 'camada-padrao'].map(i => {
            const e = document.getElementById(i);
            const r = (i === 'camada-nome' ? e : (e.parentElement.querySelector('.br-select') || e)).getBoundingClientRect();
            return [Math.round(r.left), Math.round(r.right)];
        }));
        afirmar.ok(caixas.every(c => Math.abs(c[0] - caixas[0][0]) <= 1 && Math.abs(c[1] - caixas[0][1]) <= 1), 'Modelo, Nome e Padrão do traço devem ter a mesma largura: ' + JSON.stringify(caixas));
        // o diálogo não fecha ao editar um campo numérico
        await page.fill('#camada-largura', '1.5');
        await page.dispatchEvent('#camada-largura', 'input');
        afirmar.ok(await page.evaluate(() => document.getElementById('camada-nome').offsetParent !== null), 'o diálogo fechou ao editar o campo numérico');
        await page.evaluate(() => document.getElementById('camada-salvar').click());
        await esperarRender(page, 2000);
        const n = await page.evaluate(() => [...document.querySelectorAll('#report-pages svg path')].filter(x => /stroke-width:\s*1\.5px/.test(x.getAttribute('style') || '')).length);
        afirmar.ok(n > 0, 'nenhum traço com 1,5 px no mapa após salvar');
        afirmar.semErros(erros);
        await page.close();
    }
};

const { abrir, esperarRender, afirmar } = require('../lib');

module.exports = {
    nome: 'Editar camada: alinhamento dos campos e aplicação da largura do traço',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        await page.evaluate(() => document.querySelector('#lista-arquivos .camada-item:not(.is-fixa) [data-acao="editar"]').click());
        await page.waitForSelector('#camada-nome', { state: 'visible' });
        // Nome na primeira linha e prévia na última, na largura da janela; entre eles, os pares: padrão e largura; cada cor e a transparência dela
        const [[nome], [modelo], [previa], ...pares] = await page.evaluate(() => [['camada-nome'], ['camada-modelo'], ['camada-previa'], ['camada-padrao', 'camada-largura'], ['camada-cor', 'camada-transp-traco'], ['camada-fill', 'camada-transp']].map(par => par.map(i => {
            const e = document.getElementById(i), r = (e.closest('.select-field')?.querySelector('.br-select') || e.closest('.numero-campo') || e).getBoundingClientRect();
            return [r.left, r.right, r.bottom].map(Math.round);
        })));
        const perto = (a, b) => Math.abs(a - b) <= 1;
        afirmar.ok(pares.every(([e, d]) => perto(e[0], nome[0]) && perto(d[1], nome[1]) && e[1] < d[0] && perto(e[2], d[2])), 'campos em pares alinhados às bordas do Nome: ' + JSON.stringify([nome, ...pares]));
        afirmar.ok([modelo, previa].every(c => perto(c[0], nome[0]) && perto(c[1], nome[1])) && nome[2] < modelo[2] && previa[2] > pares[2][1][2], 'Nome primeiro e prévia por último, na mesma largura: ' + JSON.stringify([nome, modelo, previa]));
        afirmar.ok(perto(pares[0][0][1] - pares[0][0][0], pares[0][1][1] - pares[0][1][0]), 'Padrão e Largura devem ter a mesma largura: ' + JSON.stringify(pares[0]));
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

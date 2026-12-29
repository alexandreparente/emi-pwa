const { abrir, esperarRender, espera, afirmar } = require('../lib');

/** Nomes das entradas da legenda, na ordem em que aparecem */
const legenda = (page) => page.evaluate(() => [...document.querySelectorAll('#report-pages .bk-legenda')][0]?.innerText.split('\n').map(t => t.trim()).filter(Boolean) || []);
/** Ids das linhas da tabela do card 1 */
const linhas = (page) => page.evaluate(() => [...document.querySelectorAll('#lista-arquivos .camada-item')].map(tr => tr.dataset.camada));

module.exports = {
    nome: 'Camadas fixas: Centróide, Vértices e divisão municipal na tabela (cadeado, ordem, legenda e mapa)',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        await esperarRender(page, 2500);
        await page.waitForFunction(() => window.__emilayout, null, { timeout: 5000 });

        const ids = await linhas(page);
        afirmar.ok(['@centroide', '@vertices', '@municipios'].every(i => ids.includes(i)), 'faltam camadas fixas na tabela: ' + ids);
        const fixa = await page.evaluate(() => [...document.querySelectorAll('#lista-arquivos .camada-item.is-fixa')].map(tr => ({ id: tr.dataset.camada, cadeado: !!tr.querySelector('.camada-cadeado'), excluir: !!tr.querySelector('[data-acao=excluir]'), editar: !!tr.querySelector('[data-acao=editar]') })));
        afirmar.igual(fixa.length, 3, 'linhas fixas');
        fixa.forEach(f => { afirmar.ok(f.cadeado, f.id + ' sem cadeado'); afirmar.ok(!f.excluir && f.editar, f.id + ': deve ter editar e não excluir'); });

        // Edição de estilo e do nome na legenda (camada fixa abre a mesma janela, sem modelo nem área/vértices)
        await page.click('.camada-item[data-camada="@centroide"] [data-acao=editar]');
        await page.waitForSelector('#camada-dialog[open]');
        afirmar.igual(await page.evaluate(() => document.getElementById('camada-titulo').textContent), 'Propriedades da camada', 'título da janela');
        const vis = (ids) => page.evaluate((l) => l.map(i => { const e = document.getElementById(i), v = e.tagName === 'SELECT' ? e.parentElement : e; return [i, !!v.offsetParent && !v.closest('[hidden]'), e.disabled]; }), ids);
        // Centróide: janela de camada de ponto (modelo, nome, padrão do ponto, tamanho, cor e transparência do traço e do preenchimento); contagem e tabela inativas
        const c = await vis(['camada-modelo', 'camada-nome', 'camada-ponto', 'camada-tamanho', 'camada-cor', 'camada-transp-traco', 'camada-fill', 'camada-transp', 'camada-legenda', 'camada-area', 'camada-vertices']);
        afirmar.ok(c.every(x => x[1]), 'campo oculto na janela do ponto: ' + JSON.stringify(c.filter(x => !x[1])));
        afirmar.igual(c.filter(x => x[2]).map(x => x[0]), ['camada-area', 'camada-vertices'], 'campos inativos no Centróide');
        afirmar.ok(await page.evaluate(() => /ponto/i.test(document.getElementById('camada-area-rotulo').textContent) && [...document.querySelectorAll('#camada-modelo option')].some(o => o.value === 'o-centroide')), 'rótulos de ponto ou modelo Centróide ausentes');
        afirmar.ok(await page.evaluate(() => !!document.querySelector('#camada-ponto option[value="circulo-ponto"]')), 'padrão "círculo com ponto" ausente');
        await page.fill('#camada-nome', 'Centro da área');
        await page.fill('#camada-tamanho', '2.2');
        await page.fill('#camada-transp-traco', '40');
        await page.fill('#camada-transp', '25');
        await page.evaluate(() => { const c = document.getElementById('camada-cor'); c.value = '#0000ff'; c.dispatchEvent(new Event('input', { bubbles: true })); });
        await page.click('#camada-salvar');
        await esperarRender(page, 1500);
        afirmar.ok((await legenda(page)).includes('Centro da área'), 'nome editado não chegou à legenda');
        const g = await page.evaluate(() => [...document.querySelectorAll('#report-pages .bk-mapa svg circle')].filter(c => c.getAttribute('r') === '2.2').map(c => c.getAttribute('style')));
        afirmar.ok(g.length >= 1 && /stroke:#0000ff/.test(g[0]) && /fill-opacity:0?\.75/.test(g[0]) && /stroke-opacity:0?\.6/.test(g[0]), 'centróide no mapa sem o tamanho, a cor e as transparências editados: ' + JSON.stringify(g));
        // camada de arquivo abre normalmente depois (campos reabilitados)
        await page.click('.camada-item:not(.is-fixa) [data-acao=editar]');
        await page.waitForSelector('#camada-dialog[open]');
        afirmar.ok(await page.evaluate(() => ['camada-modelo', 'camada-padrao', 'camada-area', 'camada-vertices'].every(i => !document.getElementById(i).disabled)), 'campos continuam desabilitados na camada de arquivo');
        await page.click('#camada-cancelar');

        // Limites municipais: janela de polígono (padrão do traço, largura, preenchimento e transparência), área e vértices inativos; legenda com o retângulo
        await page.click('.camada-item[data-camada="@municipios"] [data-acao=editar]');
        await page.waitForSelector('#camada-dialog[open]');
        const m = await vis(['camada-modelo', 'camada-padrao', 'camada-cor', 'camada-largura', 'camada-transp-traco', 'camada-transp', 'camada-legenda', 'camada-area', 'camada-vertices']);
        afirmar.ok(m.every(x => x[1]) && !(await vis(['camada-tamanho']))[0][1], 'janela de polígono: ' + JSON.stringify(m));
        afirmar.igual(m.filter(x => x[2]).map(x => x[0]), ['camada-area', 'camada-vertices'], 'campos inativos nos Limites municipais');
        await page.click('#camada-cancelar');
        afirmar.ok(await page.evaluate(() => [...document.querySelectorAll('#report-pages .bk-legenda .lg-i')].filter(i => /Limites municipais/.test(i.textContent)).every(i => i.querySelector('svg rect'))), 'Limites municipais na legenda não é o retângulo');

        // Ordem: subir o Vértices para o topo muda a legenda e a ordem de desenho no mapa
        const antes = await legenda(page);
        afirmar.ok(antes.indexOf('Centro da área') < antes.indexOf('Vértices'), 'legenda inicial: ' + antes);
        await page.click('.camada-item[data-camada="@vertices"] [data-acao=subir]');
        await esperarRender(page, 1500);
        const depois = await legenda(page);
        afirmar.ok(depois.indexOf('Vértices') < depois.indexOf('Centro da área'), 'legenda após subir: ' + depois);
        afirmar.igual((await linhas(page)).slice(0, 2), ['@vertices', '@centroide'], 'ordem da tabela');

        // Divisão municipal desenhada no mapa e na legenda; a caixa a oculta
        await page.waitForFunction(() => document.querySelector('#report-pages .lim-municipal'), null, { timeout: 15000 });
        afirmar.ok((await legenda(page)).some(t => /Limites municipais/.test(t)), 'legenda sem a divisão municipal');
        const n = await page.evaluate(() => document.querySelectorAll('#report-pages .mapa-svg path.lim-municipal, #report-pages svg path.lim-municipal').length);
        afirmar.ok(n > 0, 'mapa sem linhas municipais');
        await page.click('#camada-vis-municipios');
        await esperarRender(page, 1500);
        afirmar.igual(await page.evaluate(() => document.querySelectorAll('#report-pages path.lim-municipal').length), 0, 'linhas municipais após ocultar');
        afirmar.ok(!(await legenda(page)).some(t => /Limites municipais/.test(t)), 'legenda ainda cita a divisão municipal');
        await page.click('#camada-vis-municipios');
        await page.waitForFunction(() => document.querySelector('#report-pages path.lim-municipal'), null, { timeout: 8000 });

        // Definições: ordem e visibilidade vão e voltam
        await page.click('#camada-vis-municipios');
        const def = await page.evaluate(async () => { const { coletar } = await import('/js/ui/settings-file.js'); const d = coletar(); return { o: d.ordemCamadas, v: d.municipiosVisivel, e: d.estiloFixas }; });
        afirmar.igual(def.v, false, 'municipiosVisivel salvo'); afirmar.igual(Object.keys(def.e), ['@centroide'], 'estiloFixas salvo'); afirmar.igual(def.o.slice(0, 2), ['@vertices', '@centroide'], 'ordemCamadas salva');

        // Validação do estilo vindo de arquivo de definições: descarta o inválido e o que é igual ao padrão
        const v = await page.evaluate(async () => { const m = await import('/js/nucleo/camadas/estilo-fixas.js'); return m.limparEstilos({ '@vertices': { cor: 'vermelho', tamanho: 99, nome: '  Pontos  ', legenda: false }, '@municipios': { padrao: 'xx', largura: .2 }, '@outra': { cor: '#fff' } }); });
        afirmar.igual(Object.keys(v), ['@vertices'], 'camadas fixas guardadas (a igual ao padrão e a desconhecida saem)');
        afirmar.igual([v['@vertices'].nome, v['@vertices'].tamanho, v['@vertices'].legenda, v['@vertices'].cor, v['@vertices'].preenchimento], ['Pontos', 3, false, '#ffffff', '#111111'], 'limparEstilos: valida e completa com o padrão');

        // Remover a camada real deixa a tabela vazia (fixas só existem com camadas)
        await page.click('.camada-item:not(.is-fixa) [data-acao=excluir]');
        await espera(300);
        afirmar.ok(!(await linhas(page)).some(i => !i.startsWith('@')), 'camada real ainda presente');
        afirmar.semErros(erros);
        await page.close();
    }
};

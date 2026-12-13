/* Unir feições separadas, pesquisa, lista de camadas e avisos (Chromium): a camada carregada fica com a marca da cor dela na
 * lista; a barra de pesquisa mostra o nome da camada selecionada, procura em todas as colunas (sem acento nem maiúsculas),
 * escolhe a feição, liga o Identificar e volta ao nome com Esc; em edição, Unir dois polígonos separados faz um
 * multipolígono (uma linha da tabela, área somada), que se seleciona no mapa, se divide, se separa e tem Excluir vértice ativo,
 * se salva e volta à edição; ao abrir de novo, a primeira camada vem selecionada; os avisos ficam pequenos no canto do
 * mapa, sem receber cliques (o erro, em vermelho); em tela pequena, a pesquisa cabe entre o ☰ e a caixa de ferramentas. */
const { afirmar, ligarSelecionar, aba } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quad = (x0, x1, y0, y1) => ({ type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });
const ARQUIVO = { name: 'lotes.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { name: 'Lote 1', matricula: 1234 }, geometry: quad(-47.9, -47.895, -15.8, -15.795) },
    { type: 'Feature', properties: { name: 'Lote 2', matricula: 5678 }, geometry: quad(-47.89, -47.885, -15.8, -15.795) },
    { type: 'Feature', properties: { name: 'Sítio São José', matricula: 91 }, geometry: quad(-47.9, -47.885, -15.79, -15.785) },
] })) };

module.exports = {
    nome: 'Unir separados (multipolígono), pesquisa na camada, marca de cor na lista, primeira camada ao abrir e avisos discretos',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850, { dicas: true });
        const estado = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const c = state.camadas[0];
            return { sel: state.selecionada === (c && c.id), atual: state.feicaoAtual, ferramenta: state.ferramenta, editando: !!state.editando,
                rascunho: state.rascunho.map(f => f.geometry.type + ':' + f.properties.nome), feicoes: c ? c.feicoes.map(f => f.geometry.type + ':' + f.properties.nome) : [], cor: c && c.cor };
        });
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);

        await page.setInputFiles('#camadas-arquivo', ARQUIVO);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await page.waitForTimeout(400);

        // marca da cor da camada antes do nome
        const marca = await page.evaluate(() => { const m = document.querySelector('.camada-item .queue-item-name > span:first-child > .camada-marca'), r = m.getBoundingClientRect();
            const q = m.querySelector('.icone-square');   // ícone square (SVG) na cor da camada
            return { cor: q && getComputedStyle(q).backgroundColor, lado: [Math.round(r.width), Math.round(r.height)], antes: m === m.parentElement.firstChild, texto: m.parentElement.textContent }; });
        const hex = (await estado()).cor, rgb = `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;
        afirmar.ok(marca.cor === rgb && marca.antes && marca.lado[0] === marca.lado[1] && marca.lado[0] <= 12 && marca.texto === 'lotes', 'quadrado pequeno com a cor da camada antes do nome: ' + JSON.stringify(marca) + ' ' + rgb);

        // pesquisa: nome da camada selecionada; a lupa abre o campo
        const barra = () => page.evaluate(() => ({ nome: document.getElementById('pesquisa-nome').hidden ? null : document.getElementById('pesquisa-nome').textContent,
            campo: !document.getElementById('pesquisa-campo').hidden, lupa: !document.getElementById('pesquisa-menu-busca').disabled,
            itens: [...document.querySelectorAll('#pesquisa-resultados:not([hidden]) .pesquisa-item')].map(b => b.innerText.replace(/\s+/g, ' ')),
            resumo: (document.querySelector('#pesquisa-resultados:not([hidden]) .pesquisa-resumo') || {}).textContent || '' }));
        afirmar.igual(await barra(), { nome: 'lotes', campo: false, lupa: true, itens: [], resumo: '' }, 'barra de pesquisa com o nome da camada selecionada');
        const marcaPq = await page.evaluate(() => { const m = document.querySelector('#pesquisa-nome > .camada-marca'); const q = m && m.querySelector('.icone-square'); return m && { cor: q && getComputedStyle(q).backgroundColor, antes: m === m.parentElement.firstChild }; });
        afirmar.ok(marcaPq && marcaPq.cor === rgb && marcaPq.antes, 'na barra de pesquisa, a mesma marca de cor antes do nome: ' + JSON.stringify(marcaPq));
        await page.click('#pesquisa-nome');
        afirmar.ok(await page.evaluate(() => document.activeElement.id === 'pesquisa-campo'), 'tocar no nome troca o nome pelo campo, com o foco');
        await page.fill('#pesquisa-campo', 'sao JOSE');
        await page.waitForTimeout(300);
        let b = await barra();
        afirmar.ok(b.nome === null && b.campo && b.itens.length === 1 && /Sítio São José/.test(b.itens[0]) && b.resumo === '1 feição', 'sem acento e sem maiúsculas: ' + JSON.stringify(b));
        await page.fill('#pesquisa-campo', '567');
        await page.waitForTimeout(300);
        b = await barra();
        afirmar.ok(b.itens.length === 1 && /Lote 2/.test(b.itens[0]) && /matricula: 5678/.test(b.itens[0]), 'procura nas outras colunas (número): ' + JSON.stringify(b.itens));
        await page.fill('#pesquisa-campo', 'lote');
        await page.waitForTimeout(300);
        afirmar.igual((await barra()).itens.length, 2, 'dois lotes');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(500);
        let e = await estado();
        const ident = await page.evaluate(() => ({ ligado: document.getElementById('identificar-abrir').getAttribute('aria-pressed'), nome: (document.querySelector('#identificar-corpo input, #identificar-corpo td:nth-child(2)') || {}).textContent }));
        afirmar.ok(e.atual && e.atual.chave === 1 && ident.ligado === 'true' && (await barra()).itens.length === 0, 'Enter escolhe o resultado marcado: a feição fica escolhida e o Identificar ligado: ' + JSON.stringify([e.atual, ident]));
        afirmar.ok(await page.evaluate(() => /Lote 2/.test(document.getElementById('identificar').innerText)), 'Identificar mostra a feição escolhida');
        await page.focus('#pesquisa-campo');
        await page.keyboard.press('Escape');
        afirmar.igual(await barra(), { nome: 'lotes', campo: false, lupa: true, itens: [], resumo: '' }, 'Esc volta ao nome da camada');

        // avisos: no canto de baixo à esquerda do mapa, pequenos, sem receber cliques
        await page.setInputFiles('#camadas-arquivo', { name: 'ruim.geojson', mimeType: 'application/geo+json', buffer: Buffer.from('{"type":"FeatureCollection","features":[]}') });
        await page.waitForTimeout(500);
        const t = await page.evaluate(() => { const el = document.getElementById('toast'), r = el.getBoundingClientRect(), m = document.getElementById('mapa').getBoundingClientRect(), s = getComputedStyle(el);
            return { erro: el.classList.contains('danger'), dentro: r.left >= m.left + 10 && r.bottom <= m.bottom - 10 && r.top > m.top + m.height / 2, largura: r.width, clique: s.pointerEvents,
                fonte: getComputedStyle(el.querySelector('.content')).fontSize, sm: (() => { const d = document.createElement('div'); d.style.fontSize = 'var(--ui-fonte-sm)'; document.body.append(d); const f = getComputedStyle(d).fontSize; d.remove(); return f; })() }; });
        afirmar.ok(t.erro && t.dentro && t.largura <= 380 && t.clique === 'none' && t.fonte === t.sm, 'aviso de erro: vermelho, no canto de baixo à esquerda do mapa, estreito, sem receber cliques, texto em --ui-fonte-sm: ' + JSON.stringify(t));

        // edição: unir dois polígonos separados vira um multipolígono
        await page.click('#mapa-ajustar');
        await page.waitForTimeout(500);
        // os dois lotes, embaixo (o da esquerda é o Lote 1); o sítio, em cima
        const pts = await page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const ps = [...document.querySelectorAll(`.leaflet-camada-${state.camadas[0].id}-pane path`)].map(p => p.getBoundingClientRect()).map(r => [r.x + r.width / 2, r.y + r.height / 2]);
            ps.sort((a, b) => a[1] - b[1]);
            const [l1, l2] = ps.slice(1).sort((a, b) => a[0] - b[0]);
            const m = document.getElementById('mapa').getBoundingClientRect();
            return { l1, l2, sitio: ps[0], fora: [m.x + 30, m.y + m.height - 60] };
        });
        const tocar = async ([x, y]) => { await page.mouse.click(x, y); await page.waitForTimeout(300); };
        await page.click('#ferr-editar');
        await page.waitForSelector('.camada-em-edicao');
        await ligarSelecionar(page);
        await tocar(pts.l1);
        await page.click('#ferr-unir');
        await page.waitForTimeout(200);
        afirmar.ok(/Toque no polígono a mesclar/.test(await toast()), 'dica curta do Mesclar feições: ' + await toast());
        await tocar(pts.l2);
        e = await estado();
        afirmar.igual(e.rascunho, ['MultiPolygon:Lote 1', 'Polygon:Sítio São José'], 'separados viram um multipolígono, no lugar do primeiro, com os atributos dele');
        afirmar.ok(/^Multipolígono: [\d,]+ ha/.test(await toast()), 'aviso da união: ' + await toast());
        const sel = () => page.evaluate(() => ({ dividir: document.getElementById('ferr-dividir').disabled, unir: document.getElementById('ferr-unir').disabled, vertice: document.getElementById('ferr-vertice').disabled,
            separar: document.getElementById('ferr-separar').disabled, vermelho: Math.min(1, [...document.querySelectorAll('.leaflet-container path')].filter(p => p.getAttribute('stroke') === '#e52207').length),
            linhas: document.querySelectorAll('#tabela-corpo tr').length }));
        afirmar.igual(await sel(), { dividir: false, unir: false, vertice: false, separar: false, vermelho: 1, linhas: 0 }, 'o multipolígono fica selecionado (em vermelho): Unir, Dividir, Separar e Excluir vértice ativos');
        await tocar(pts.fora);
        afirmar.ok(!(await estado()).atual && (await sel()).vermelho === 0, 'tocar fora tira a seleção do multipolígono');
        await tocar(pts.l2);
        e = await estado();
        afirmar.ok(e.atual && typeof e.atual.chave === 'string' && (await sel()).vermelho === 1, 'tocar numa parte seleciona o multipolígono: ' + JSON.stringify(e.atual));
        await aba(page, 'tabela');
        await page.waitForTimeout(300);
        afirmar.igual((await sel()).linhas, 2, 'uma linha da tabela por feição (o multipolígono é uma)');
        await page.click('#ferr-desfazer'); await page.waitForTimeout(300);
        afirmar.igual((await estado()).rascunho.length, 3, 'desfazer a união');
        await page.click('#ferr-refazer'); await page.waitForTimeout(300);
        afirmar.igual((await estado()).rascunho, ['MultiPolygon:Lote 1', 'Polygon:Sítio São José'], 'refazer a união');
        await page.click('#ferr-salvar'); await page.waitForTimeout(300);
        afirmar.igual((await estado()).feicoes, ['MultiPolygon:Lote 1', 'Polygon:Sítio São José'], 'salvo na camada');
        await page.click('#ferr-editar');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        afirmar.ok(await page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); return document.querySelectorAll(`.leaflet-camada-${state.camadas[0].id}-pane path`).length === 2; }), 'fora da edição, o multipolígono é uma feição no mapa');
        afirmar.ok(/\(2 partes\)/.test(await page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return state.camadas[0].feicoes[0].geometry.coordinates.length === 2 ? '(2 partes)' : '';
        })), 'duas partes');

        // ao abrir de novo: a primeira camada vem selecionada (pesquisa e Editar já valem nela); o multipolígono volta à edição
        await page.reload();
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await page.waitForTimeout(400);
        afirmar.ok((await estado()).sel && await page.evaluate(() => document.querySelector('.camada-item').classList.contains('active') && document.getElementById('pesquisa-nome').textContent === 'lotes' && !document.getElementById('ferr-editar').disabled),
            'ao abrir, a primeira camada da lista fica selecionada');
        await page.click('#ferr-editar');
        await page.waitForSelector('.camada-em-edicao');
        afirmar.igual((await estado()).rascunho, ['MultiPolygon:Lote 1', 'Polygon:Sítio São José'], 'o multipolígono volta à edição');
        await page.click('#ferr-editar');
        afirmar.semErros(erros);
        await page.close();

        // tela pequena: a pesquisa entre o ☰ e a caixa de ferramentas, sem sobrepor; o aviso acima da barra de zoom
        const p2 = await abrirMapa(ctx, 375, 740);
        const pg = p2.page;
        const r = await pg.evaluate(() => {
            const q = (s) => document.querySelector(s).getBoundingClientRect();
            const pq = q('#pesquisa'), menu = q('.painel-alternar'), caixa = q('.caixa-ferramentas'), zoom = q('.mapa-flutuante');
            return { entre: pq.left > menu.right && pq.right < caixa.left && Math.abs(pq.top - menu.top) < 1 && Math.abs(pq.height - menu.height) < 1, largura: pq.width,
                semZoom: zoom.top > pq.bottom, nome: document.getElementById('pesquisa-nome').textContent };
        });
        afirmar.ok(r.entre && r.semZoom && r.largura > 150 && r.nome === 'Nenhuma camada selecionada', 'tela pequena: pesquisa entre o ☰ e a caixa: ' + JSON.stringify(r));
        await pg.evaluate(async () => { const { showToast } = await import('./base/interface/componentes/govbr-ds-mod/toast/toast.js'); showToast('Teste de aviso'); });
        await pg.waitForTimeout(400);
        const t2 = await pg.evaluate(() => { const r = document.getElementById('toast').getBoundingClientRect(), z = document.querySelector('.mapa-flutuante').getBoundingClientRect(), c = document.querySelector('.caixa-ferramentas').getBoundingClientRect();
            return { acimaDoZoom: r.bottom < z.top, foraDaCaixa: r.right < c.left, esquerda: r.left }; });
        afirmar.ok(t2.acimaDoZoom && t2.foraDaCaixa && t2.esquerda < 20, 'tela pequena: aviso acima da barra de zoom e à esquerda da caixa: ' + JSON.stringify(t2));
        afirmar.semErros(p2.erros);
        await pg.close();
    }
};

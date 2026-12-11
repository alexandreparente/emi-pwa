/* Vértices de feições múltiplas (Chromium). Num multipolígono de duas partes: selecionado, as partes vão para o desenho
 * (em vermelho) e Excluir vértice fica ativo; tocar numa parte e arrastar um vértice dela muda só essa parte (Desfazer
 * volta); tocar no ponto do meio de um lado (ou arrastá-lo) insere um vértice; tocar fora recompõe o multipolígono; a parte arrastada
 * sobre a outra deixa o multipolígono inválido (aviso). Excluir vértice marca os vértices das duas partes, apaga o tocado
 * só na parte dele e recusa deixar uma parte com menos de 3 vértices. Numa multilinha, Excluir vértice recusa deixar uma
 * parte com menos de 2 vértices; o menu de contexto também exclui vértice da feição múltipla. */
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quad = (x0, x1, y0, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
const arquivo = (nome, features) => ({ name: nome, mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features })) });
const GLEBA = arquivo('gleba.geojson', [{ type: 'Feature', properties: { name: 'Gleba' },
    geometry: { type: 'MultiPolygon', coordinates: [quad(-47.90, -47.896, -15.80, -15.796), quad(-47.894, -47.890, -15.80, -15.796)] } }]);
const RIOS = arquivo('rios.geojson', [{ type: 'Feature', properties: { name: 'Rio' },
    geometry: { type: 'MultiLineString', coordinates: [[[-47.90, -15.80], [-47.895, -15.80], [-47.89, -15.80]], [[-47.90, -15.79], [-47.89, -15.79]]] } }]);

module.exports = {
    nome: 'Vértices de feições múltiplas: mover, inserir e excluir em qualquer parte, com recusa e desfazer',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1440, 900);
        const geom = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.rascunho[0].geometry);
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);
        const ativo = (id) => page.evaluate((i) => !document.getElementById(i).disabled, id);
        const vermelhos = () => page.evaluate(() => [...document.querySelectorAll('.leaflet-container path')].filter(p => p.getAttribute('stroke') === '#e52207').length);
        const marcas = () => page.evaluate(() => [...document.querySelectorAll('.leaflet-vertices-excluir-pane path')].map(p => {
            const r = p.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];
        }));
        const tocar = async ([x, y]) => { await page.mouse.click(x, y); await page.waitForTimeout(300); };
        const arrastar = async ([x, y], [x2, y2]) => {
            await page.mouse.move(x, y); await page.waitForTimeout(100);
            await page.mouse.down(); await page.waitForTimeout(100);
            for (let i = 1; i <= 10; i++) { await page.mouse.move(x + (x2 - x) * i / 10, y + (y2 - y) * i / 10); await page.waitForTimeout(50); }
            await page.mouse.up(); await page.waitForTimeout(400);
        };
        const meio = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

        await page.setInputFiles('#camadas-arquivo', GLEBA);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await page.click('#mapa-ajustar');
        await page.waitForTimeout(500);
        await page.click('#ferr-editar');
        await page.waitForSelector('.camada-em-edicao');
        await page.click('#ferr-selecionar');
        // posições dos 8 vértices (A: 0–3, B: 4–7; cada um: x0y0, x1y0, x1y1, x0y1), pelas marcas de Excluir vértice
        const caminho = await page.evaluate(() => document.querySelector('.leaflet-desenho-multi-pane path').getBoundingClientRect());
        const centroA = [caminho.x + caminho.width * 0.2, caminho.y + caminho.height / 2], centroB = [caminho.x + caminho.width * 0.8, caminho.y + caminho.height / 2];
        afirmar.ok(!(await ativo('ferr-vertice')), 'sem seleção, Excluir vértice inativo');
        await tocar(centroB);
        afirmar.ok(await ativo('ferr-vertice') && await vermelhos() > 0, 'multipolígono selecionado (partes em vermelho): Excluir vértice ativo');
        afirmar.igual(await page.evaluate(() => document.querySelectorAll('.leaflet-desenho-multi-pane path').length), 0, 'as partes saem do painel das múltiplas e vão para o desenho');
        await page.click('#ferr-vertice');
        await page.waitForTimeout(300);
        const pts = await marcas();
        afirmar.igual(pts.length, 8, 'os vértices das duas partes marcados');
        await page.click('#ferr-selecionar');
        await page.waitForTimeout(200);

        // mover: o canto x0y0 da parte B, 40 px para baixo (os cantos da direita ficam sob a caixa de ferramentas)
        await tocar(centroB);
        await arrastar(pts[4], [pts[4][0], pts[4][1] + 40]);
        let g = await geom();
        afirmar.ok(g.type === 'MultiPolygon' && g.coordinates.length === 2 && g.coordinates[1][0][0][1] < -15.8001 && g.coordinates[0][0][0][1] === -15.8,
            'o vértice da parte B se move; a parte A fica igual: ' + JSON.stringify(g.coordinates[1][0][0]));
        await page.click('#ferr-desfazer'); await page.waitForTimeout(300);
        g = await geom();
        afirmar.ok(g.type === 'MultiPolygon' && Math.abs(g.coordinates[1][0][0][1] - -15.8) < 1e-9, 'Desfazer volta o vértice');

        // inserir: toque no ponto do meio do lado de baixo da parte B
        await tocar(centroB);
        await tocar(meio(pts[4], pts[5]));
        g = await geom();
        afirmar.igual([g.coordinates[0][0].length, g.coordinates[1][0].length], [5, 6], 'um vértice inserido na parte B');
        // arrastar o ponto do meio do lado de cima da parte B também insere
        await arrastar(meio(pts[6], pts[7]), [meio(pts[6], pts[7])[0], meio(pts[6], pts[7])[1] - 30]);
        g = await geom();
        afirmar.ok(g.coordinates[1][0].length === 7 && Math.max(...g.coordinates[1][0].map(c => c[1])) > -15.7959, 'arrastar o ponto do meio insere um vértice no lugar solto: ' + g.coordinates[1][0].length);
        await page.click('#ferr-desfazer'); await page.waitForTimeout(300);
        // tocar fora recompõe o multipolígono (fora da seleção, sem aviso de inválido)
        await tocar([caminho.x + caminho.width / 2, caminho.y - 80]);
        afirmar.ok(await vermelhos() === 0 && await page.evaluate(() => document.querySelectorAll('.leaflet-desenho-multi-pane path').length) === 1 && !/inválido/.test(await toast()),
            'tocar fora tira a seleção e o multipolígono volta inteiro ao painel das múltiplas');
        afirmar.igual((await geom()).coordinates[1][0].length, 6, 'a mudança continua depois de recompor');

        // a parte B arrastada para dentro da A: multipolígono inválido (aviso ao sair da seleção)
        await tocar(centroB);
        await arrastar(pts[7], centroA);
        await tocar([caminho.x + caminho.width / 2, caminho.y - 80]);
        afirmar.ok(/multipolígono ficou inválido/.test(await toast()), 'aviso de multipolígono inválido: ' + await toast());
        await page.click('#ferr-desfazer'); await page.waitForTimeout(300);
        await page.click('#ferr-desfazer'); await page.waitForTimeout(300);
        afirmar.igual((await geom()).coordinates.map(p => p[0].length), [5, 5], 'Desfazer duas vezes volta ao multipolígono lido');

        // Excluir vértice: apaga só na parte tocada; recusa parte com menos de 3 vértices
        await tocar(centroA);
        await page.click('#ferr-vertice');
        await page.waitForTimeout(300);
        await tocar(pts[0]);
        afirmar.igual((await geom()).coordinates.map(p => p[0].length), [4, 5], 'vértice apagado só na parte A');
        afirmar.igual((await marcas()).length, 7, 'marcas atualizadas');
        await tocar((await marcas())[0]);
        afirmar.igual((await geom()).coordinates.map(p => p[0].length), [4, 5], 'a parte A fica com 3 vértices');
        afirmar.ok(/Cada parte do multipolígono precisa de pelo menos 3 vértices/.test(await toast()), 'aviso dos 3 vértices: ' + await toast());
        await tocar(pts[7]);
        afirmar.igual((await geom()).coordinates.map(p => p[0].length), [4, 4], 'vértice apagado na parte B');
        await page.click('#ferr-desfazer'); await page.waitForTimeout(300);
        afirmar.igual((await geom()).coordinates.map(p => p[0].length), [4, 5], 'Desfazer volta o vértice');
        await page.click('#ferr-salvar'); await page.waitForTimeout(300);

        // multilinha: Excluir vértice (menu de contexto e ferramenta), recusa parte com menos de 2 vértices
        await page.click('#ferr-editar');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        await page.setInputFiles('#camadas-arquivo', RIOS);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); const c = state.camadas.find(x => x.nome === 'rios'); bus.emit('pedir-edicao', c.id); });
        await page.waitForSelector('.camada-em-edicao');
        await page.click('#mapa-ajustar');
        await page.waitForTimeout(500);
        await page.click('#ferr-selecionar');
        const r = await page.evaluate(() => document.querySelector('.leaflet-desenho-multi-pane path').getBoundingClientRect());
        await tocar([r.x + r.width / 4, r.bottom]);
        afirmar.ok(await ativo('ferr-vertice'), 'multilinha selecionada: Excluir vértice ativo');
        await page.click('#ferr-vertice');
        await page.waitForTimeout(300);
        const vl = await marcas();
        afirmar.igual(vl.length, 5, 'os vértices das duas linhas marcados');
        await tocar(vl[3]);
        afirmar.ok(/Cada parte da multilinha precisa de pelo menos 2 vértices/.test(await toast()), 'aviso dos 2 vértices: ' + await toast());
        await page.click('#ferr-selecionar');
        await page.waitForTimeout(200);
        await page.mouse.click(vl[1][0], vl[1][1], { button: 'right' });
        await page.waitForTimeout(200);
        await page.click('.menu-contexto >> text=Excluir vértice');
        await page.waitForTimeout(300);
        g = await geom();
        afirmar.igual([g.type, g.coordinates.map(l => l.length)], ['MultiLineString', [2, 2]], 'o menu de contexto exclui o vértice do meio da primeira linha');
        afirmar.semErros(erros);
        await page.close();
    }
};

/* Caixa delimitadora (Chromium): na camada de polígonos ou de linhas selecionada, um retângulo por feição (o envelope do
 * JSTS, em graus), numa camada nova de polígonos com os atributos; a linha sem área no retângulo fica de fora; camada de
 * pontos: botão inativo. */
const { afirmar, tocarFerramenta } = require('../lib');
const { abrirMapa } = require('./01-carga');

const geo = (features) => Buffer.from(JSON.stringify({ type: 'FeatureCollection', features }));
const TRIANGULO = { type: 'Feature', properties: { nome: 'T', codigo: 7 }, geometry: { type: 'Polygon', coordinates: [[[-47.9, -15.8], [-47.88, -15.8], [-47.89, -15.77], [-47.9, -15.8]]] } };
const MULTI = { type: 'Feature', properties: { nome: 'M' }, geometry: { type: 'MultiPolygon', coordinates: [[[[-47.8, -15.8], [-47.79, -15.8], [-47.79, -15.79], [-47.8, -15.8]]], [[[-47.7, -15.7], [-47.69, -15.7], [-47.69, -15.69], [-47.7, -15.7]]]] } };

module.exports = {
    nome: 'Caixa delimitadora: um retângulo por feição, numa camada nova de polígonos',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const carregar = async (nome, features, n) => {
            await page.setInputFiles('#camadas-arquivo', { name: nome, mimeType: 'application/geo+json', buffer: geo(features) });
            await page.waitForFunction((k) => document.querySelectorAll('.camada-item[data-camada]').length === k, n);
        };
        const nova = () => page.evaluate(async () => { const c = (await import('./js/nucleo/aplicativo-estado.js')).state.camadas[0];
            return { nome: c.nome, tipo: c.tipo, feicoes: c.feicoes.map(f => ({ p: f.properties, g: f.geometry.type, c: f.geometry.coordinates[0].map(x => x.map(v => +v.toFixed(6))) })) }; });
        await carregar('pontos.geojson', [{ type: 'Feature', properties: { nome: 'P' }, geometry: { type: 'Point', coordinates: [-47.9, -15.8] } }], 1);
        afirmar.ok(await page.isDisabled('#ferr-caixa'), 'camada de pontos: Caixa delimitadora inativa');

        await carregar('lotes.geojson', [TRIANGULO, MULTI], 2);
        afirmar.ok(!(await page.isDisabled('#ferr-caixa')), 'camada de polígonos: ativa');
        await tocarFerramenta(page, 'caixa');
        await page.waitForSelector('#caixa-dialog[open]');
        afirmar.ok(await page.isDisabled('#caixa-selecionadas') && !(await page.isChecked('#caixa-orientada')), 'sem feição selecionada, Apenas feições selecionadas inativa; Orientada desmarcada');
        await page.click('#caixa-ok');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 3);
        let r = await nova();
        afirmar.igual([r.nome, r.tipo, r.feicoes.length], ['lotes (caixa delimitadora)', 'poligono', 2], 'camada nova de polígonos, um retângulo por feição');
        const caixa = (o, s, l, n) => [[o, s], [o, n], [l, n], [l, s], [o, s]].map(x => x.map(v => +v.toFixed(6)));
        const igualAnel = (a, b) => a.length === 5 && b.every(p => a.some(q => q[0] === p[0] && q[1] === p[1]));
        afirmar.ok(r.feicoes[0].g === 'Polygon' && igualAnel(r.feicoes[0].c, caixa(-47.9, -15.8, -47.88, -15.77)), 'triângulo: o retângulo dos extremos: ' + JSON.stringify(r.feicoes[0].c));
        afirmar.igual(r.feicoes[0].p, { nome: 'T', observacao: '', codigo: 7 }, 'com os atributos da feição');
        afirmar.ok(igualAnel(r.feicoes[1].c, caixa(-47.8, -15.8, -47.69, -15.69)), 'multipolígono: um retângulo só, das duas partes: ' + JSON.stringify(r.feicoes[1].c));

        // linhas: a que só vai de leste a oeste não tem área e fica de fora
        await carregar('ruas.geojson', [{ type: 'Feature', properties: { nome: 'Diagonal' }, geometry: { type: 'LineString', coordinates: [[-47.9, -15.8], [-47.85, -15.75]] } },
            { type: 'Feature', properties: { nome: 'Reta' }, geometry: { type: 'LineString', coordinates: [[-47.9, -15.8], [-47.85, -15.8]] } }], 4);
        await tocarFerramenta(page, 'caixa');
        await page.waitForSelector('#caixa-dialog[open]');
        afirmar.ok(await page.isDisabled('#caixa-selecionadas') && !(await page.isChecked('#caixa-orientada')), 'sem feição selecionada, Apenas feições selecionadas inativa; Orientada desmarcada');
        await page.click('#caixa-ok');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 5);
        r = await nova();
        afirmar.igual([r.nome, r.feicoes.map(f => f.p.nome)], ['ruas (caixa delimitadora)', ['Diagonal']], 'linhas: só a que tem área no retângulo');

        // orientada, só da feição selecionada: um retângulo de 400 × 100 m girado 30° volta igual (a caixa comum teria quase 3 vezes a área)
        const M = 111320, cosLat = Math.cos(15.8 * Math.PI / 180), giro = Math.PI / 6;
        const cantos = [[0, 0], [400, 0], [400, 100], [0, 100], [0, 0]].map(([x, y]) => [-47.6 + (x * Math.cos(giro) - y * Math.sin(giro)) / (M * cosLat), -15.8 + (x * Math.sin(giro) + y * Math.cos(giro)) / M]);
        await carregar('girado.geojson', [{ type: 'Feature', properties: { nome: 'Girado' }, geometry: { type: 'Polygon', coordinates: [cantos] } }, TRIANGULO], 6);
        await page.click('.camada-item:has-text("girado") .queue-item-name');
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); state.feicaoAtual = { camada: state.selecionada, chave: 0 }; bus.emit('feicao-atual', state.feicaoAtual); });
        await tocarFerramenta(page, 'caixa');
        await page.click('label[for="caixa-orientada"]');
        await page.click('label[for="caixa-selecionadas"]');
        await page.click('#caixa-ok');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 7);
        r = await nova();
        afirmar.igual([r.nome, r.feicoes.map(f => f.p.nome)], ['girado (caixa delimitadora orientada)', ['Girado']], 'orientada, só da feição selecionada');
        const longe = Math.max(...cantos.map(p => Math.min(...r.feicoes[0].c.map(q => Math.hypot((p[0] - q[0]) * M * cosLat, (p[1] - q[1]) * M)))));
        afirmar.ok(r.feicoes[0].c.length === 5 && longe < 3, `o retângulo girado volta igual (até ${longe.toFixed(2)} m)`);
        afirmar.igual(erros, [], 'sem erros no console');
        await page.close();
    },
};

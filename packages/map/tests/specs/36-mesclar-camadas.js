/* Mesclar camadas (Chromium): a camada selecionada e outra do mesmo tipo, escolhida na janela, viram uma camada nova com
 * as feições das duas e a união das colunas criadas; as originais não mudam; só camadas do mesmo tipo aparecem na
 * janela; sem outra do mesmo tipo, o botão fica inativo. */
const { afirmar, escolher } = require('../lib');
const { abrirMapa } = require('./01-carga');

const poli = (x, props) => ({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [[[x, -15.8], [x + 0.01, -15.8], [x + 0.01, -15.79], [x, -15.79], [x, -15.8]]] } });
const geo = (features) => Buffer.from(JSON.stringify({ type: 'FeatureCollection', features }));

module.exports = {
    nome: 'Mesclar camadas: duas camadas do mesmo tipo numa nova, com a união das colunas',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const carregar = async (nome, features, n) => {
            await page.setInputFiles('#camadas-arquivo', { name: nome, mimeType: 'application/geo+json', buffer: geo(features) });
            await page.waitForFunction((k) => document.querySelectorAll('.camada-item[data-camada]').length === k, n);
        };
        await page.click('#ferr-ferramentas');
        await carregar('lotes.geojson', [poli(-47.9, { nome: 'A', dono: 'Ana' })], 1);
        afirmar.ok(await page.isDisabled('#ferr-mesclar-camadas'), 'sem outra camada do mesmo tipo: Mesclar camadas inativo');
        await carregar('ruas.geojson', [{ type: 'Feature', properties: { nome: 'R' }, geometry: { type: 'LineString', coordinates: [[-47.9, -15.8], [-47.8, -15.8]] } }], 2);
        await carregar('glebas.geojson', [poli(-47.88, { nome: 'G1', area: 3 }), poli(-47.86, { nome: 'G2', area: 4 })], 3);
        // colunas criadas diferentes nas duas camadas de polígonos
        const ids = await page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const por = (n) => state.camadas.find(c => c.nome === n);
            por('lotes').campos = [{ nome: 'quadra', tipo: 'texto' }];
            por('glebas').campos = [{ nome: 'matricula', tipo: 'numero' }, { nome: 'quadra', tipo: 'texto' }];
            return { lotes: por('lotes').id, glebas: por('glebas').id };
        });
        await page.click('.camada-item[data-camada]:has-text("glebas") .queue-item-name');
        afirmar.ok(!(await page.isDisabled('#ferr-mesclar-camadas')), 'com outra camada de polígonos: ativo');
        await page.click('#ferr-mesclar-camadas');
        await page.waitForSelector('#mesclar-dialog[open]');
        afirmar.igual(await page.evaluate(() => [...document.getElementById('mesclar-camada').options].map(o => o.text)), ['lotes'], 'na janela, só as camadas do mesmo tipo (sem a de linhas nem a própria)');
        afirmar.igual(await page.innerText('#mesclar-origem'), 'glebas', 'a janela diz a camada selecionada');
        await escolher(page, 'mesclar-camada', ids.lotes);
        await page.click('#mesclar-ok');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 4);
        const r = await page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const c = state.camadas[0];
            return { nome: c.nome, tipo: c.tipo, campos: c.campos.map(k => k.nome + ':' + k.tipo), feicoes: c.feicoes.map(f => f.properties.nome), dono: c.feicoes.map(f => f.properties.dono ?? ''),
                originais: state.camadas.slice(1).map(x => x.nome + ':' + x.feicoes.length) };
        });
        afirmar.igual([r.nome, r.tipo], ['glebas (mesclada com lotes)', 'poligono'], 'camada nova de polígonos, com o nome das duas');
        afirmar.igual(r.feicoes, ['G1', 'G2', 'A'], 'as feições das duas, as da selecionada primeiro');
        afirmar.igual(r.campos, ['matricula:numero', 'quadra:texto'], 'união das colunas criadas, sem repetir');
        afirmar.igual(r.dono, ['', '', 'Ana'], 'os atributos de cada feição (a coluna que falta fica vazia)');
        afirmar.igual(r.originais.sort(), ['glebas:2', 'lotes:1', 'ruas:1'], 'as originais não mudam');
        afirmar.ok(/glebas \(mesclada com lotes\)" criada com 3 feições/.test(await page.innerText('#toast')), 'aviso da camada nova');
        // camada de linhas selecionada: sem outra de linhas, inativo
        await page.click('.camada-item[data-camada]:has-text("ruas") .queue-item-name');
        afirmar.ok(await page.isDisabled('#ferr-mesclar-camadas'), 'a camada de linhas, sem outra de linhas: inativo');
        afirmar.igual(erros, [], 'sem erros no console');
        await page.close();
    },
};

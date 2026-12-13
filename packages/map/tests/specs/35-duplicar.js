/* Duplicar a camada (Chromium): o botão do grupo Ferramentas copia a camada selecionada inteira, com as feições (também as
 * que o filtro esconde), os atributos, o estilo, os rótulos e o filtro, numa camada nova "<nome> (cópia)"; a original não
 * muda; na camada em edição, vale o desenho; sem camada vetorial selecionada, o botão fica inativo. */
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const poli = (x, nome) => ({ type: 'Feature', properties: { nome, area_ha: 1 }, geometry: { type: 'Polygon', coordinates: [[[x, -15.8], [x + 0.01, -15.8], [x + 0.01, -15.79], [x, -15.79], [x, -15.8]]] } });
const LOTES = JSON.stringify({ type: 'FeatureCollection', features: [poli(-47.9, 'A'), poli(-47.88, 'B')] });

module.exports = {
    nome: 'Duplicar a camada: cópia inteira, com estilo, rótulos, colunas e filtro',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const camadas = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas.map(c => ({
            id: c.id, nome: c.nome, tipo: c.tipo, origem: c.origem, cor: c.cor, espessura: c.espessura, rotulos: !!c.rotulos, filtro: c.filtro || null,
            feicoes: c.feicoes.map(f => f.properties.nome + ':' + f.properties.area_ha + ':' + f.geometry.coordinates[0][0].join(',')) })));
        await page.click('#ferr-ferramentas');
        afirmar.ok(await page.isDisabled('#ferr-duplicar'), 'sem camada selecionada: Duplicar inativo');
        await page.setInputFiles('#camadas-arquivo', { name: 'lotes.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(LOTES) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.click('.camada-item[data-camada] .queue-item-name');
        // estilo, rótulos e filtro na original
        await page.evaluate(async () => {
            const { state, bus } = await import('./js/nucleo/aplicativo-estado.js');
            const c = state.camadas[0]; c.cor = '#123456'; c.espessura = 5;
            bus.emit('alternar-rotulos', c.id, 'rotulos');
            bus.emit('filtro-camada', c.id, { ligado: true, regras: [{ coluna: 'nome', regra: 'igual', valor: 'A', condicao: 'e' }] });
        });
        afirmar.ok(!(await page.isDisabled('#ferr-duplicar')), 'camada vetorial selecionada: Duplicar ativo');
        await page.click('#ferr-duplicar');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 2);
        const [copia, original] = await camadas();
        afirmar.igual(copia.nome, 'lotes (cópia)', 'nome da cópia');
        afirmar.ok(copia.id !== original.id && copia.origem === 'criada', 'camada nova, criada no app');
        afirmar.igual(copia.feicoes, original.feicoes, 'as duas feições (também a que o filtro esconde), com os atributos e a geometria');
        afirmar.igual([copia.tipo, copia.cor, copia.espessura, copia.rotulos, JSON.stringify(copia.filtro)], [original.tipo, '#123456', 5, true, JSON.stringify(original.filtro)], 'estilo, rótulos e filtro copiados');
        afirmar.ok(/Camada "lotes \(cópia\)" criada com 2 feições/.test(await page.innerText('#toast')), 'aviso da cópia');
        // a cópia é independente: mudar a geometria dela não muda a original
        const indep = await page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js');
            state.camadas[0].feicoes[0].geometry.coordinates[0][0][0] = 0; return state.camadas[1].feicoes[0].geometry.coordinates[0][0][0]; });
        afirmar.igual(indep, -47.9, 'a geometria da original não muda com a cópia');

        // na camada em edição, vale o desenho: uma feição a mais
        await page.click('.camada-item[data-camada]:has-text("lotes (cópia)") .queue-item-name');
        await page.click('#ferr-editar');
        await page.waitForSelector('.camada-em-edicao');
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js');
            bus.emit('criar-feicao', { type: 'Feature', properties: { nome: 'C' }, geometry: { type: 'Polygon', coordinates: [[[-47.86, -15.8], [-47.85, -15.8], [-47.85, -15.79], [-47.86, -15.79], [-47.86, -15.8]]] } }); });
        await page.waitForTimeout(200);
        const nDesenho = await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.rascunho.length);
        await page.click('#ferr-ferramentas');   // recolhe as de edição; a edição continua
        await page.click('#ferr-duplicar');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 3);
        const nova = (await camadas())[0];
        afirmar.ok(nova.nome === 'lotes (cópia) (cópia)' && nova.feicoes.length === nDesenho, 'cópia da camada em edição, com o desenho (' + nDesenho + ' feições): ' + nova.nome + ' ' + nova.feicoes.length);
        afirmar.igual(erros, [], 'sem erros no console');
        await page.close();
    },
};

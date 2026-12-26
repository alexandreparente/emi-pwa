/* Arquivo com mais de um tipo de feição no EMIMap (Chromium): uma camada por tipo, os pontos por cima, cada uma com as colunas das suas
 * feições e só com o botão de desenho do seu tipo; a camada mista guardada por uma versão anterior é separada ao abrir. */
const { afirmar, tocarFerramenta } = require('../lib');
const { abrirMapa } = require('./01-carga');

const F = (properties, geometry) => ({ type: 'Feature', properties, geometry });
const A = F({ nome: 'lote', dono: 'Ana' }, { type: 'Polygon', coordinates: [[[-47.9, -15.8], [-47.89, -15.8], [-47.89, -15.79], [-47.9, -15.79], [-47.9, -15.8]]] });
const L = F({ nome: 'cerca', fios: 4 }, { type: 'LineString', coordinates: [[-47.9, -15.8], [-47.88, -15.8]] });
const P = F({ nome: 'marco' }, { type: 'Point', coordinates: [-47.895, -15.795] });

module.exports = {
    nome: 'Arquivo misto: uma camada por tipo, colunas, ferramenta de desenho e camada mista guardada',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        await page.setInputFiles('#camadas-arquivo', { name: 'campo.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [P, A, L] })) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 3);
        afirmar.igual(await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas.map(c => [c.nome, c.tipo, c.feicoes.length, c.campos.map(x => x.nome).join()])),
            [['campo (pontos)', 'ponto', 1, ''], ['campo (linhas)', 'linha', 1, 'fios'], ['campo (polígonos)', 'poligono', 1, 'dono']], 'camadas');
        await page.click('.camada-item:has-text("campo (linhas)") .queue-item-name');
        await tocarFerramenta(page, 'editar');
        afirmar.igual(await page.evaluate(() => ['poligono', 'linha', 'ponto'].map(t => document.getElementById('ferr-' + t).hidden)), [true, false, true], 'na edição, só o desenho do tipo da camada');

        // camada mista de antes: separada pela regra que o projeto guardado usa
        const partes = await page.evaluate(async (feicoes) => {
            const { separarMista } = await import('./js/nucleo/camadas-regras.js'), base = { id: 'c1', nome: 'velha', cor: '#00b4d8', campos: [], feicoes };
            return [separarMista({ ...base, tipo: 'misto' }), separarMista({ ...base, tipo: 'misto', feicoes: feicoes.slice(1, 2) }), separarMista({ ...base, tipo: 'misto', consulta: {} })].map(l => l.map(c => [c.id, c.nome, c.tipo, c.cor, c.feicoes.length]));
        }, [P, A, L]);
        afirmar.igual(partes, [[['c1', 'velha (pontos)', 'ponto', '#00b4d8', 1], ['c1-linha', 'velha (linhas)', 'linha', '#00b4d8', 1], ['c1-poligono', 'velha (polígonos)', 'poligono', '#00b4d8', 1]],
            [['c1', 'velha', 'poligono', '#00b4d8', 1]], [['c1', 'velha', 'misto', '#00b4d8', 3]]], 'mista guardada; de um tipo só; de consulta, como está');
        afirmar.semErros(erros);
        await page.close();
    }
};

/* Uma camada por tipo de feição (nucleo/vector/por-tipo.js): o arquivo com vários tipos é separado em polígonos, linhas e pontos, sem
 * perder feições, inclusive as de uma GeometryCollection; o de um tipo só fica inteiro, sem sufixo; e a parte relida das definições. */
const path = require('path'), { pathToFileURL } = require('url');
const { RAIZ, afirmar } = require('../lib');

const importar = (rel) => import(pathToFileURL(path.join(RAIZ, 'base/nucleo/vector', rel)).href);
const P = { type: 'Point', coordinates: [-35, -7] }, L = { type: 'LineString', coordinates: [[-35, -7], [-34.9, -7]] }, A = { type: 'Polygon', coordinates: [[[-35, -7], [-34.9, -7], [-34.9, -7.1], [-35, -7]]] };
const F = (nome, geometry) => ({ type: 'Feature', properties: { nome }, geometry });

module.exports = {
    nome: 'Uma camada por tipo de feição: arquivo misto separado, coleção, tipo único e parte relida',
    async run() {
        const { parseGeoJson } = await importar('readers.js'), { separarPorTipo, parteDoTipo } = await importar('por-tipo.js');
        const lidas = parseGeoJson({ type: 'FeatureCollection', features: [F('p1', P), F('l1', L), F('g', { type: 'GeometryCollection', geometries: [P, A, L] }), F('p2', P)] });
        const resumo = (partes) => partes.map(p => [p.kind, p.sufixo, p.features.map(f => f.name)]);
        afirmar.igual(resumo(separarPorTipo(lidas)), [['poly', ' (polígonos)', ['g']], ['line', ' (linhas)', ['l1', 'g']], ['point', ' (pontos)', ['p1', 'g', 'p2']]], 'uma parte por tipo, na ordem de desenho');
        const so = parseGeoJson({ type: 'FeatureCollection', features: [F('a', L), F('b', L)] });
        afirmar.igual(resumo(separarPorTipo(so)), [['line', '', ['a', 'b']]], 'um tipo só: inteiro e sem sufixo');
        afirmar.igual(separarPorTipo([]), [], 'nenhuma feição');
        afirmar.igual(resumo([parteDoTipo(lidas, 'line'), parteDoTipo(so)]), [['line', ' (linhas)', ['l1', 'g']], ['line', '', ['a', 'b']]], 'parte relida pelo tipo guardado');
        for (const [f, tipo, msg] of [[lidas, undefined, 'mais de um tipo'], [so, 'poly', 'não tem mais']]) {
            let erro = '';
            try { parteDoTipo(f, tipo); } catch (e) { erro = e.message; }
            afirmar.ok(erro.includes(msg), `recusa: ${msg} (${erro})`);
        }
    }
};

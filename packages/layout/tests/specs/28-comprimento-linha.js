/* Comprimento das linhas (Node): geodésico no GRS80, pela GeographicLib (nucleo/geo/geodesia.js, o mesmo cálculo do EMIMap), e
 * igual na lista Dados e na tabela, também com a linha longe do meridiano central do fuso. Valores do PROJ (Geod, GRS80). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

const modulo = (rel) => import(pathToFileURL(path.join(RAIZ, rel)).href);
const LINHAS = [
    { nome: 'curta', coords: [[-15.80, -47.90], [-15.79, -47.90], [-15.79, -47.885]], m: 2713.7478891333867 },
    { nome: 'longa', coords: [[-7.1, -34.9], [-15.8, -47.9], [-30.03, -51.23]], m: 3325070.945218016 },
];

module.exports = {
    nome: 'Comprimento das linhas: geodésico (GeographicLib), igual na lista Dados e na tabela',
    async run() {
        globalThis.window = globalThis.window || globalThis;
        for (const b of ['proj4/proj4.js', 'jsts/jsts.min.js', 'geographiclib/geographiclib-geodesic.min.js'])
            vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'base/nucleo/vendor', b), 'utf8'));
        const { medidaDaCamada, textoMedida } = await modulo('js/nucleo/util/dados-auto.js');
        const { computeDocumento } = await modulo('js/nucleo/layout/compute.js');
        const camada = { id: 'c', nome: 'Linhas', principal: true, tabelaVertices: true, features: LINHAS.map(l => ({ kind: 'line', name: l.nome, coords: l.coords })) };

        const dados = medidaDaCamada(camada), total = LINHAS.reduce((s, l) => s + l.m, 0);
        afirmar.perto(dados.valor, total, 1e-6, 'lista Dados');
        afirmar.igual(textoMedida(dados), '3.327,78 km', 'texto da lista Dados');
        const doc = computeDocumento({ camadas: [camada], modelo: { blocos: [] }, escalas: [1000, 100000, 10000000] });
        const tabela = doc.tabelas[0].linhas.map(l => l.comp);
        LINHAS.forEach((l, i) => afirmar.perto(tabela[i], l.m, 1e-6, 'tabela, linha ' + l.nome));
        afirmar.perto(tabela.reduce((s, m) => s + m, 0), dados.valor, 1e-9, 'a soma da tabela é a medida da lista Dados');
    }
};

/* Bibliotecas e dados de terceiros (docs/ARQUITETURA.md, seção 8): cada um fica numa pasta própria em vendor/, com a licença ou a nota de
 * origem junto (LICENSE*, LICENCE*, COPYING* ou LEIAME*). As licenças pedem que o aviso acompanhe as cópias, e o site publicado
 * é uma cópia: a montagem leva vendor/ inteiro. */
const fs = require('fs'), path = require('path');
const { afirmar } = require('../lib');

const VENDOR = path.resolve(__dirname, '../../vendor');
const AVISO = /^(licen[cs]e|copying|leiame)/i;

function temAviso(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).some(e => (e.isFile() && AVISO.test(e.name)) || (e.isDirectory() && temAviso(path.join(dir, e.name))));
}

module.exports = {
    nome: 'Licenças: cada biblioteca de vendor/ em pasta própria, com a licença junto',
    async run() {
        const itens = fs.readdirSync(VENDOR, { withFileTypes: true });
        afirmar.ok(itens.length > 0, 'vendor/ vazio');
        const soltos = itens.filter(e => e.isFile()).map(e => e.name);
        afirmar.igual(soltos, [], 'arquivos soltos em vendor/ (cada biblioteca vai numa pasta, com a licença)');
        const sem = itens.filter(e => e.isDirectory() && !temAviso(path.join(VENDOR, e.name))).map(e => e.name);
        afirmar.igual(sem, [], 'bibliotecas sem arquivo de licença (LICENSE, COPYING ou LEIAME)');
    }
};

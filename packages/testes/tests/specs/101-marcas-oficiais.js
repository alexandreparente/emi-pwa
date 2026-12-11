/* Marcas de órgãos públicos (docs/ARQUITETURA.md, seção 3, regra 6): o aplicativo não traz logotipos oficiais nem timbres de órgãos.
 *   - código, CSS, app.html e itens/ não citam órgão;
 *   - a lista de logotipos e a de timbres saem vazias e não há SVG de logotipo: o usuário envia o próprio e digita o timbre. */
const fs = require('fs'), path = require('path');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const MARCAS = /\b(ibama|icmbio|prevfogo|bras[ãa]o da rep[úu]blica|minist[ée]rio d[oa]s? )/i;

function listar(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const p = path.join(dir, e.name);
        return e.isDirectory() ? (['vendor', 'tests'].includes(e.name) && dir === RAIZ ? [] : listar(p)) : [p];
    });
}

module.exports = {
    nome: 'Sem marcas oficiais: nenhum logotipo nem timbre de órgão público no aplicativo',
    async run() {
        const citam = listar(RAIZ).filter(p => /\.(js|css|html|json|svg)$/.test(p) && MARCAS.test(fs.readFileSync(p, 'utf8')))
            .map(p => path.relative(RAIZ, p));
        afirmar.igual(citam, [], 'código, CSS, app.html e itens/ sem marca de órgão público');
        const json = (a) => JSON.parse(fs.readFileSync(path.join(RAIZ, a), 'utf8'));
        afirmar.igual(json('itens/logotipos/logotipos.json').logotipos, [], 'lista de logotipos vazia');
        afirmar.igual(json('itens/timbres/timbres.json').timbres, [], 'lista de timbres vazia');
        afirmar.igual(fs.readdirSync(path.join(RAIZ, 'itens/logotipos')).filter(f => f.endsWith('.svg')), [], 'sem SVG de logotipo');
    }
};

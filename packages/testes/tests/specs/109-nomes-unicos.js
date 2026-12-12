/* V6. Unicidade de nomes (docs/plano/verificacoes.md): no app montado, nenhum nome de arquivo JS ou CSS se repete, para
 * que o nome diga sozinho qual arquivo é (assunto e papel, com hífen: docs/plano/F1b.md). Vale para o app (js/, css/) e
 * os pacotes compartilhados (nucleo/, plataforma/, interface/, modulos/); ficam de fora vendor/ e tests/.
 * EXCECOES: nomes que podem se repetir; PENDENCIAS: repetições conhecidas a resolver (catraca: a lista só diminui; uma
 * pendência que deixou de existir vira aviso, para sair da lista). */
const fs = require('fs'), path = require('path');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const PASTAS = ['js', 'css', 'base/nucleo', 'base/plataforma', 'base/interface', 'base/modulos'];
const EXCECOES = ['main.js', 'app.css', 'tokens-app.css', 'ds-ajustes-app.css'];
const PENDENCIAS = [];

function listar(dir) {
    const d = path.join(RAIZ, dir);
    if (!fs.existsSync(d)) return [];
    return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'vendor' || e.name === 'tests' ? []
        : e.isDirectory() ? listar(dir + '/' + e.name) : /\.(js|css)$/.test(e.name) ? [dir + '/' + e.name] : []);
}

module.exports = {
    nome: 'Nomes únicos: nenhum nome de arquivo JS ou CSS se repete no app montado',
    async run() {
        const porNome = new Map();
        for (const f of PASTAS.flatMap(listar)) { const n = path.posix.basename(f); porNome.set(n, [...(porNome.get(n) || []), f]); }
        const repetidos = [...porNome].filter(([n, l]) => l.length > 1 && !EXCECOES.includes(n));
        const novos = repetidos.filter(([n]) => !PENDENCIAS.includes(n));
        afirmar.ok(!novos.length, `${novos.length} nome(s) repetido(s) (renomeie com assunto e papel):\n  ` + novos.map(([n, l]) => `${n}: ${l.join(', ')}`).join('\n  '));
        const avisos = PENDENCIAS.filter(n => !repetidos.some(([r]) => r === n)).map(n => `pendência "${n}" não se repete mais: tire-a de PENDENCIAS`);
        return { avisos };
    }
};

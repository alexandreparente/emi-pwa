/* Lista de imagens SVG (catalogos/criar-lista-svg.js, compartilhado): validação da lista e carga das listas reais. */
const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

module.exports = {
    nome: 'Lista de SVG: lista validada e itens da lista existem como arquivo',
    async run() {
        const { criarListaSvg } = await import(pathToFileURL(path.join(RAIZ, 'base/plataforma/catalogos/criar-lista-svg.js')).href);
        const c = criarListaSvg({ pasta: 'x', chave: 'itens', nomes: { item: 'Item', ignorado: 'ignorado', lista: 'itens' } });
        const r = c.parse({ padrao: 'b', itens: [
            { id: 'a', nome: 'A', arquivo: 'a.svg' },
            { id: 'a', nome: 'repetido', arquivo: 'a2.svg' },
            { id: 'b', nome: 'B', arquivo: 'b.svg' },
            { id: 'c d', arquivo: 'c.svg' },
            { id: 'e', arquivo: '../fora.svg' },
            { id: 'f', arquivo: 'f.png' },
            null
        ] });
        afirmar.igual(r.itens.map(i => i.id), ['a', 'b'], 'só itens válidos entram');
        afirmar.igual(r.defaultId, 'b', 'padrão da lista');
        afirmar.igual(r.ignored.length, 5, 'cinco entradas ignoradas com motivo');
        afirmar.ok(r.ignored.every(m => /ignorado: /.test(m)), 'mensagens: ' + r.ignored.join(' | '));
        afirmar.igual(c.parse({ padrao: 'zzz', itens: [{ id: 'a', arquivo: 'a.svg' }] }).defaultId, 'a', 'padrão inexistente cai no 1º item');
        afirmar.igual(c.parse(null).itens.length, 0, 'sem lista');

        // listas reais do app: todo item aponta para um .svg que existe e passa nas regras de SVG (menos o limite de tamanho)
        const { svgProblem } = await import(pathToFileURL(path.join(RAIZ, 'base/nucleo/util/svg.js')).href);
        const problemas = [];
        for (const pasta of ['logotipos', 'nortes']) {
            const dir = path.join(RAIZ, 'itens', pasta), json = path.join(dir, pasta + '.json');
            if (!fs.existsSync(json)) continue;
            const lido = criarListaSvg({ pasta, chave: pasta, nomes: { item: 'Item', ignorado: 'ignorado', lista: pasta } }).parse(JSON.parse(fs.readFileSync(json, 'utf8')));
            lido.ignored.forEach(m => problemas.push(pasta + ': ' + m));
            for (const it of lido.itens) {
                const f = path.join(dir, it.file);
                if (!fs.existsSync(f)) { problemas.push(`${pasta}/${it.file}: arquivo não existe`); continue; }
                const p = svgProblem(fs.readFileSync(f, 'utf8'), Infinity);   // o limite de tamanho vale só para SVG enviado pelo usuário
                if (p) problemas.push(`${pasta}/${it.file}: ${p}`);
            }
        }
        afirmar.ok(!problemas.length, problemas.join('\n  '));
    }
};

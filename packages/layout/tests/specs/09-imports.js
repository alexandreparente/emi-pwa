/* Verificação estática: todo `import` aponta para um arquivo existente e para um export que existe.
 * Pega erros de caminho/nome em módulos que só carregam sob demanda (diálogos, editor de temas…). */
const fs = require('fs'), path = require('path');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const PASTAS = ['js', 'base/nucleo', 'base/plataforma', 'base/interface', 'base/modulos'];   // o app e os pacotes compartilhados (sem vendor/)

function listar(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => d.name === 'vendor' ? [] : d.isDirectory() ? listar(path.join(dir, d.name)) : d.name.endsWith('.js') ? [path.join(dir, d.name)] : []); }

function exportsDe(arq) {
    const s = fs.readFileSync(arq, 'utf8'), nomes = new Set();
    for (const m of s.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/g)) nomes.add(m[1]);
    // declarações múltiplas na mesma linha: export const A = 1, B = 2;
    for (const m of s.matchAll(/^export\s+(?:const|let|var)\s+(.+)$/gm)) for (const n of m[1].matchAll(/(?:^|,)\s*([\w$]+)\s*=(?!=)/g)) nomes.add(n[1]);
    for (const m of s.matchAll(/export\s*\{([^}]*)\}/g)) m[1].split(',').forEach(x => { const n = x.trim().split(/\s+as\s+/).pop(); if (n) nomes.add(n); });
    if (/export\s+default/.test(s)) nomes.add('default');
    return nomes;
}

module.exports = {
    nome: 'Imports: todos resolvem para arquivo e export existentes',
    async run() {
        const problemas = [];
        for (const f of PASTAS.flatMap(p => listar(path.join(RAIZ, p)))) {
            const s = fs.readFileSync(f, 'utf8');
            for (const m of s.matchAll(/import\s*(?:\{([^}]*)\}|([\w$]+))?\s*(?:,\s*\{([^}]*)\})?\s*from\s*'([^']+)'/g)) {
                const alvo = m[4].startsWith('#') ? path.join(RAIZ, 'base', m[4].slice(1)) : path.resolve(path.dirname(f), m[4]);   // #pacote/ = base/pacote (import map)
                const rel = path.relative(RAIZ, f);
                if (!fs.existsSync(alvo)) { problemas.push(`${rel}: arquivo não existe → ${m[4]}`); continue; }
                const ex = exportsDe(alvo);
                for (const n of [m[1], m[3]].filter(Boolean).flatMap(l => l.split(',')).map(x => x.trim().split(/\s+as\s+/)[0]).filter(Boolean))
                    if (!ex.has(n)) problemas.push(`${rel}: '${n}' não é exportado por ${m[4]}`);
            }
        }
        afirmar.ok(!problemas.length, problemas.join('\n    '));
    }
};

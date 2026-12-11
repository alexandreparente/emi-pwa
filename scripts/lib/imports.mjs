/* Analisador único de imports relativos de um módulo JS (usado pelo scripts/montar.mjs e pelo spec de pacotes,
 * testes/estaticos/pacotes.mjs). Reconhece `import ... from`, `export ... from`, `import '...'` (só efeito) e
 * `import('...')` dinâmico com texto literal; ignora comentários. Recebe o texto do arquivo; devolve os especificadores
 * relativos ('./x.js', '../y.js'), sem resolver. Imports por nome de pacote ou URL ficam de fora. */

/** Texto sem comentários de bloco e de linha (os comentários citam imports ao explicar) */
export function semComentarios(texto) {
    return texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

/** Especificadores relativos importados pelo módulo */
export function importsRelativos(texto) {
    const t = semComentarios(texto);
    const re = /(?:\b(?:import|export)\b[^'"`;()]*?\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]+)\1/g;
    return [...t.matchAll(re)].map(m => m[2]);
}

/** Caminho (POSIX, relativo à raiz do app) do arquivo que `especificador` importa a partir de `arquivo` */
export function resolver(arquivo, especificador) {
    const dir = arquivo.includes('/') ? arquivo.slice(0, arquivo.lastIndexOf('/')) : '.';
    const partes = [];
    for (const p of (dir + '/' + especificador).split('/')) {
        if (p === '' || p === '.') continue;
        if (p === '..') partes.pop(); else partes.push(p);
    }
    return partes.join('/');
}

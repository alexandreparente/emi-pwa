/* Analisador único de imports de um módulo JS (usado pelo scripts/montar.mjs e pelo spec de pacotes,
 * testes/estaticos/pacotes.mjs) e a regra de onde cada arquivo de pacote compartilhado fica no app montado.
 * Reconhece `import ... from`, `export ... from`, `import '...'` (só efeito) e `import('...')` dinâmico com texto
 * literal; ignora comentários. Especificadores locais: relativos ('./x.js', '../y.js') e de pacote compartilhado
 * ('#nucleo/util/bus.js', pelo import map do app.html e pelo package.json do app montado). URL fica de fora. */

/** Arquivo que a montagem gera na raiz de cada app (não está em packages/): a lista do que o service worker baixa na instalação */
export const LISTA_DE_ARQUIVOS = 'arquivos-do-app.js';

/** Pacotes compartilhados que o import map nomeia (#pacote/) */
export const PACOTES_DO_MAPA = ['nucleo', 'plataforma', 'interface', 'modulos'];

/** Caminho no app montado do arquivo `f` (POSIX, relativo ao pacote) do pacote compartilhado `pacote`: em base/<pacote>/,
 *  menos as exceções, que ficam na raiz do app: o sw.js (o escopo do service worker é a pasta dele), os itens/
 *  da plataforma (uma pasta itens/ só por app, com a do app) e o pacote testes (tests/ e o package.json) */
export function destinoNoApp(pacote, f) {
    if (pacote === 'testes' || (pacote === 'plataforma' && (f === 'sw.js' || f.startsWith('itens/')))) return f;
    return 'base/' + pacote + '/' + f;
}

/** Texto sem comentários de bloco e de linha (os comentários citam imports ao explicar) */
export function semComentarios(texto) {
    return texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

/** Especificadores locais (relativos e #pacote/) importados pelo módulo */
export function importsLocais(texto) {
    const t = semComentarios(texto);
    const re = /(?:\b(?:import|export)\b[^'"`;()]*?\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])((?:\.{1,2}|#[a-z]+)\/[^'"]+)\1/g;
    return [...t.matchAll(re)].map(m => m[2]);
}

/** Caminho (POSIX, relativo à raiz do app) do arquivo que `especificador` importa a partir de `arquivo` */
export function resolver(arquivo, especificador) {
    if (especificador.startsWith('#')) return 'base/' + especificador.slice(1);   // o import map: #pacote/ → ./base/pacote/
    const dir = arquivo.includes('/') ? arquivo.slice(0, arquivo.lastIndexOf('/')) : '.';
    const partes = [];
    for (const p of (dir + '/' + especificador).split('/')) {
        if (p === '' || p === '.') continue;
        if (p === '..') partes.pop(); else partes.push(p);
    }
    return partes.join('/');
}

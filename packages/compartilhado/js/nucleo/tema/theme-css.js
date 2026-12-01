/**
 * Teste do CSS de um tema carregado pelo usuário (funções puras, sem DOM).
 *
 * Um tema é um arquivo .css no mesmo formato dos de itens/temas/: regras sob `.rpage[data-theme="id"]`
 * que definem as variáveis `--rp-*` do layout. O teste aceita só esse formato, para que o CSS de um tema
 * não consiga alterar a interface do aplicativo nem carregar nada de fora:
 *
 *   - só regras simples (sem @-regras como @import e @media, sem regras aninhadas);
 *   - todo seletor começa com `.rpage[data-theme="id"]`, com o mesmo id em todo o arquivo;
 *   - nada de url(), imagens, barra invertida nem "<";
 *   - a regra `.rpage[data-theme="id"]` define todas as variáveis obrigatórias (as do aplicativo, `obrigatorias`).
 *
 * Marca d'água e faixas são feitas com ::before e ::after (content com texto simples).
 */

/** Tamanho máximo do CSS de um tema */
export const MAX_THEME_CSS = 100 * 1024;

const FORBIDDEN = /@|url\s*\(|image-set\s*\(|image\s*\(|expression\s*\(|javascript:|behavior\s*:|-moz-binding|\\|</i;
const HEAD = /^\.rpage\[data-theme=(["'])([\w-]+)\1\]/;
const TAIL = /^[\s\w.#>+~*:()\-[\]="'^$|%]*$/;

/**
 * Testa o CSS de um tema.
 * @param {string} text CSS do tema
 * @param {string[]} obrigatorias variáveis que a regra do tema precisa definir (as de `obrig` no modelo do aplicativo)
 * @returns {{ ok: boolean, id: string, problems: string[] }} `id` é o identificador do tema, lido dos seletores
 */
export function validateThemeCss(text, obrigatorias = []) {
    const problems = [];
    const fail = (message) => { if (problems.length < 6) problems.push(message); };
    if (typeof text !== 'string' || !text.trim()) return { ok: false, id: '', problems: ['O arquivo está vazio.'] };
    if (text.length > MAX_THEME_CSS) return { ok: false, id: '', problems: ['O CSS é maior que ' + MAX_THEME_CSS / 1024 + ' KB.'] };

    const css = text.replace(/\/\*[\s\S]*?\*\//g, '');
    if (css.includes('/*')) fail('Comentário sem fechamento (falta */).');
    const bad = css.match(FORBIDDEN);
    if (bad) fail('Trecho não permitido: "' + bad[0] + '". Não use @-regras (@import, @media...), url(), imagens, barra invertida nem "<".');

    const rule = /([^{}]*)\{([^{}]*)\}/g;
    const ids = new Set(), rootVars = new Set();
    let count = 0;
    for (const m of css.matchAll(rule)) {
        count++;
        let isRoot = false;
        for (const selector of m[1].split(',').map(s => s.trim())) {
            const head = selector.match(HEAD);
            if (!head) { fail('Seletor fora do tema: "' + selector.slice(0, 60) + '". Todo seletor deve começar com .rpage[data-theme="id"].'); continue; }
            ids.add(head[2]);
            const tail = selector.slice(head[0].length);
            if (!TAIL.test(tail)) fail('Seletor com caracteres não aceitos: "' + selector.slice(0, 60) + '".');
            if (tail.trim() === '') isRoot = true;
        }
        for (const declaration of m[2].split(';').map(d => d.trim()).filter(Boolean)) {
            const parts = declaration.match(/^([\w-]+)\s*:\s*([\s\S]+)$/);
            if (!parts) { fail('Declaração inválida: "' + declaration.slice(0, 50) + '".'); continue; }
            if (isRoot && parts[1].startsWith('--')) rootVars.add(parts[1]);
        }
    }
    const leftover = css.replace(rule, '').trim();
    if (leftover) fail('Texto fora de uma regra ou chave sem par: "' + leftover.slice(0, 40) + '".');
    if (!count) fail('Nenhuma regra encontrada.');
    if (ids.size > 1) fail('O arquivo mistura mais de um identificador de tema: ' + [...ids].join(', ') + '.');

    const id = ids.size === 1 ? [...ids][0] : '';
    if (id === 'custom') fail('O identificador "custom" é reservado.');
    const missing = obrigatorias.filter(v => !rootVars.has(v));
    if (id && missing.length) fail('Faltam variáveis em .rpage[data-theme="' + id + '"]: ' + missing.join(', ') + '.');
    return { ok: problems.length === 0, id, problems };
}

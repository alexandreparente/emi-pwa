/**
 * Edição não destrutiva dos itens que vêm com o aplicativo (itens/). Editar um item oficial grava uma cópia entre os
 * itens do usuário, com `substitui` (o id do oficial) e `base` (impressão do oficial no momento da edição). Na
 * interface a cópia ocupa o lugar do oficial, com o mesmo id; restaurar o padrão é apagar a cópia. Se o aplicativo
 * trouxer outra versão do oficial, a impressão não bate e a cópia fica "desatualizada" (o usuário decide se restaura).
 *
 *   const lista = mesclarOficiais(oficiais, doUsuario, { id: (o) => o.id, converter: (u, oficial) => receitaDe(u) });
 *   // [{ item, oficial, copia, desatualizada }]: `item` é a cópia convertida (com o id do oficial) ou o próprio oficial
 *   const meus = proprios(doUsuario);       // itens do usuário que não substituem nenhum oficial
 *
 * Esta é a única junção de oficiais com itens do usuário: a lista de Configurações e as listas do aplicativo a usam.
 */

/** JSON com as chaves em ordem (a impressão não depende da ordem das chaves) */
function jsonEstavel(v) {
    if (Array.isArray(v)) return '[' + v.map(jsonEstavel).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + jsonEstavel(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
}

/** Impressão curta de um item (FNV-1a de 32 bits do JSON estável, em hexadecimal) */
export function impressao(item) {
    const txt = jsonEstavel(item);
    let h = 0x811c9dc5;
    for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
}

/** Cópia do usuário que substitui o oficial `idOficial`, ou null */
export const copiaDe = (doUsuario = [], idOficial) => doUsuario.find(u => u.substitui === idOficial) || null;

/** Itens do usuário que não substituem nenhum oficial */
export const proprios = (doUsuario = []) => doUsuario.filter(u => !u.substitui);

/**
 * Oficiais na ordem do catálogo, cada um trocado pela cópia do usuário quando ela existe.
 * @param {object[]} oficiais
 * @param {object[]} doUsuario
 * @param {{ id?: (o) => string, converter?: (u, oficial) => object }} [o] `id` do oficial; `converter` leva a cópia ao formato do
 *   oficial (recebe também o oficial, para manter os campos que o formulário não tem)
 * @returns {{ item: object, oficial: object, copia: object|null, desatualizada: boolean }[]}
 */
export function mesclarOficiais(oficiais = [], doUsuario = [], { id = (o) => o.id, converter = (u) => u } = {}) {
    return oficiais.map(oficial => {
        const copia = copiaDe(doUsuario, id(oficial));
        return copia
            ? { item: converter(copia, oficial), oficial, copia, desatualizada: copia.base !== impressao(oficial) }
            : { item: oficial, oficial, copia: null, desatualizada: false };
    });
}

/**
 * Lista efetiva: os oficiais (ou as cópias que os substituem) e depois os itens próprios do usuário, todos no formato do oficial
 * (`converter` recebe o oficial só nas cópias; nos itens próprios, o segundo argumento é undefined).
 */
export const listaEfetiva = (oficiais, doUsuario, o = {}) => entradasEfetivas(oficiais, doUsuario, o).map(e => e.item);

/**
 * A lista efetiva com a chave de cada item, para o arranjo (ordem e ocultos, persistencia/criar-arranjos.js): a do oficial
 * (`id`, também quando a cópia o substitui) ou o id do item próprio do usuário. As mesmas chaves da lista de Configurações.
 * @returns {{ chave: string, item: object }[]}
 */
export function entradasEfetivas(oficiais, doUsuario, o = {}) {
    const id = o.id || ((x) => x.id), converter = o.converter || ((x) => x);
    return [...mesclarOficiais(oficiais, doUsuario, o).map(e => ({ chave: id(e.oficial), item: e.item })), ...proprios(doUsuario).map(u => ({ chave: u.id, item: converter(u, undefined) }))];
}

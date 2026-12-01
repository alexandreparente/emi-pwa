/**
 * Ordem das chaves nos arquivos JSON de configuração (modelos, índices de modelos e de temas).
 * Função pura: recebe um objeto e a lista de chaves na ordem desejada; as chaves que a lista não cita
 * vão depois, em ordem alfabética. Não altera o objeto recebido nem a ordem das listas (vetores).
 */
export function ordenarChaves(obj, ordem) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
    const conhecidas = ordem.filter(k => Object.hasOwn(obj, k));
    const resto = Object.keys(obj).filter(k => !ordem.includes(k)).sort();
    return Object.fromEntries([...conhecidas, ...resto].map(k => [k, obj[k]]));
}

/** Itens de um índice (`modelos.json`, `temas.json`): identificação, nome e arquivo */
const ORDEM_ITEM_INDICE = ['id', 'nome', 'arquivo'];

/**
 * Índice de itens oficiais: `{ padrao, <lista>: [{ id, nome?, arquivo }] }`.
 * @param {object} indice o JSON lido
 * @param {string} lista nome da lista (`temas`, `modelos`)
 */
export function ordenarIndice(indice, lista) {
    const ordenado = ordenarChaves(indice, ['padrao', lista]);
    if (Array.isArray(ordenado[lista])) ordenado[lista] = ordenado[lista].map(i => ordenarChaves(i, ORDEM_ITEM_INDICE));
    return ordenado;
}

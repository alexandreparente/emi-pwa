/**
 * Uma camada por tipo de feição: um arquivo com polígonos, linhas e pontos (ou uma coleção de geometrias) abre uma camada para cada
 * tipo que tem, para que a edição, o estilo e a ordem sejam os de um tipo só. Puro, sem DOM; feições no formato de readers.js.
 */
const TIPOS = [['poly', 'polígonos'], ['line', 'linhas'], ['point', 'pontos']];

/**
 * Feições lidas, separadas por tipo, na ordem polígonos, linhas e pontos (a de desenho: os pontos por cima).
 * @param {{kind: string}[]} features
 * @returns {{ kind: string, sufixo: string, features: object[] }[]}  sufixo do nome da camada: ' (linhas)'; vazio, se o arquivo só tem um tipo
 */
export function separarPorTipo(features) {
    const partes = TIPOS.map(([kind, rotulo]) => ({ kind, sufixo: ` (${rotulo})`, features: features.filter(f => f.kind === kind) })).filter(p => p.features.length);
    return partes.length > 1 ? partes : partes.map(p => ({ ...p, sufixo: '' }));
}

/** A parte do tipo `kind` do arquivo relido das definições salvas; sem o tipo guardado, só serve o arquivo de um tipo só */
export function parteDoTipo(features, kind) {
    const partes = separarPorTipo(features), parte = kind ? partes.find(p => p.kind === kind) : partes.length === 1 && partes[0];
    if (!parte) throw new Error(kind ? 'o arquivo não tem mais feições do tipo desta camada.' : 'a camada tem mais de um tipo de feição; carregue o arquivo de novo.');
    return parte;
}

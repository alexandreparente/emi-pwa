/**
 * Soma das listas de itens/ com as dos complementos (itens_addons/<nome>/), usada pelo service worker (sw.js): os complementos
 * acrescentam itens, nunca substituem os do aplicativo.
 *  - listas (arrays) de mesma chave: os do aplicativo primeiro, depois os de cada complemento, na ordem recebida;
 *  - objetos de mesma chave (ex.: equivalencias): somados, valendo o do aplicativo em chave repetida;
 *  - o resto (padrao, textos): vale o do aplicativo; a chave que só o complemento tem entra.
 * Ids repetidos ficam para o carregador de cada catálogo, que já os ignora com aviso.
 * Recebe: o JSON do aplicativo (ou null, se ele não tem o arquivo) e os dos complementos. Devolve: o JSON somado.
 */
const objeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export function somarJson(base, extras) {
    let total = base;
    for (const x of extras) {
        if (total === null || total === undefined) { total = x; continue; }
        if (Array.isArray(total) && Array.isArray(x)) { total = [...total, ...x]; continue; }
        if (!objeto(total) || !objeto(x)) continue;
        const soma = { ...total };
        for (const [k, v] of Object.entries(x)) {
            if (!(k in soma)) soma[k] = v;
            else if (Array.isArray(soma[k]) && Array.isArray(v)) soma[k] = [...soma[k], ...v];
            else if (objeto(soma[k]) && objeto(v)) soma[k] = { ...v, ...soma[k] };
        }
        total = soma;
    }
    return total;
}

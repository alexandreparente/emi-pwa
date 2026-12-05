/**
 * Histórico de desfazer e refazer do desenho: guarda cópias da lista de feições (GeoJSON) depois de cada mudança terminada
 * (desenho, vértice, divisão, união, exclusão, atributos). Uma cópia igual à atual não entra. Limite de LIMITE passos.
 *   const h = criarHistorico(inicial);  h.registrar(lista, juntar?) → true se entrou (juntar: a cópia substitui o último
 *   passo, que continua sendo um só, como ao inserir um vértice e arrastá-lo no mesmo gesto);  h.desfazer() / h.refazer() → lista ou null
 *   h.podeDesfazer(), h.podeRefazer()
 */
const LIMITE = 100;

export function criarHistorico(inicial = []) {
    let pilha = [JSON.stringify(inicial)], pos = 0;
    return {
        registrar(lista, juntar = false) {
            const s = JSON.stringify(lista);
            if (s === pilha[pos]) return false;
            if (juntar && pos > 0 && pos === pilha.length - 1) { pilha[pos] = s; return true; }
            pilha = pilha.slice(0, pos + 1);
            pilha.push(s);
            if (pilha.length > LIMITE) pilha.shift();
            pos = pilha.length - 1;
            return true;
        },
        desfazer() { return pos > 0 ? JSON.parse(pilha[--pos]) : null; },
        refazer() { return pos < pilha.length - 1 ? JSON.parse(pilha[++pos]) : null; },
        podeDesfazer: () => pos > 0,
        podeRefazer: () => pos < pilha.length - 1,
    };
}

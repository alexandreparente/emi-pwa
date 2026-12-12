/**
 * Pesquisa nas feições de uma camada (regras, sem tela): o texto procurado está contido no valor de alguma coluna (Nome,
 * Observação, as do arquivo e as criadas), sem diferenciar maiúsculas de minúsculas nem acentos ("sao" acha "São Paulo";
 * números valem pelo texto, com vírgula ou ponto decimal).
 *   normalizar(texto) → texto sem acento, em minúsculas e com os espaços juntados
 *   pesquisar(feicoes, colunas, texto, limite, aceita?) → { total, achadas: [{ indice, coluna, valor }] } (no máximo `limite`, na ordem
 *     da camada; coluna e valor: a primeira coluna em que o texto apareceu; aceita(feição): só as que passam, ex. o filtro da camada)
 *   colunaComTexto(propriedades, colunas, q) → a primeira coluna cujo valor contém q (já normalizado), ou undefined
 * Função pura.
 */
export const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Textos de um valor para comparar: o próprio e, no número, também com vírgula decimal */
function textos(v) {
    if (v === null || v === undefined || v === '') return [];
    if (typeof v === 'number') { const t = String(v); return t.includes('.') ? [t, t.replace('.', ',')] : [t]; }
    return [normalizar(v)];
}

export const colunaComTexto = (p, colunas, q) => colunas.find(c => textos((p || {})[c.nome]).some(t => t.includes(q)));

export function pesquisar(feicoes, colunas, texto, limite = 50, aceita = () => true) {
    const q = normalizar(texto);
    const achadas = [];
    let total = 0;
    if (!q) return { total, achadas };
    feicoes.forEach((f, indice) => {
        const p = (f && f.properties) || {};
        if (!aceita(f)) return;
        const col = colunaComTexto(p, colunas, q);
        if (!col) return;
        total++;
        if (achadas.length < limite) achadas.push({ indice, coluna: col.nome, valor: String(p[col.nome]) });
    });
    return { total, achadas };
}

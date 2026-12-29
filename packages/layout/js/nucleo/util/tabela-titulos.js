/**
 * Textos e colunas da tabela do layout. O título da página e o de cada tabela são editáveis no layout (clique);
 * cada camada tem a sua tabela, cujo título vem do tipo e do nome da camada.
 */
export const TITULO_TABELAS = 'Tabelas';

/** Rótulos das colunas por tipo: polígonos numeram áreas e vértices; linhas e pontos listam uma linha ou ponto por feição */
export const ROTULOS_COLUNAS = {
    poligono: {},
    linha: { ponto: 'Linha' },
    ponto: { ponto: 'Ponto' }
};

/** Coluna do comprimento, só nas tabelas de linhas: o mesmo cálculo da lista Dados, em metros ou, com a unidade 'km', em quilômetros */
const colunaComprimento = (unidade) => ({ id: 'comp', rotulo: unidade === 'km' ? 'Comp. (km)' : 'Comp. (m)', w: 22, fmt: 'comprimento' });

/** Colunas de cada tipo: pontos e linhas não têm a coluna Nº (área); linhas ganham o comprimento no fim */
export function colunasDaTabela(tipo, colunas, unidade = 'auto') {
    if (tipo === 'poligono') return colunas;
    const sem = colunas.filter(c => c.id !== 'area');
    return tipo === 'linha' ? [...sem, colunaComprimento(unidade)] : sem;
}

/** Título padrão da tabela de uma camada: "Lista de Vértices: <nome>" (polígonos) ou "Lista de <nome>" (linhas e pontos) */
export const tituloDaCamada = (tipo, nome) => (tipo === 'poligono' ? 'Lista de Vértices: ' : 'Lista de ') + nome;

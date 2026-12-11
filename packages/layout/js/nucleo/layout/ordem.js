/**
 * Ordem das chaves de um modelo de layout (arquivos de `itens/modelos/` e modelos do usuário).
 * Mesma ordem em todos os arquivos: identificação, página, textos, campos, legenda, referências, tabela e blocos.
 * Dentro de um bloco, `props` segue a ordem do esquema do tipo (nucleo/blocos/tipos.js).
 * Chaves fora da lista ficam no fim, em ordem alfabética. Função pura: não altera o que recebe.
 */
import { ordenarChaves } from '#nucleo/util/ordem-chaves.js';
import { TIPOS } from '../blocos/tipos.js';

export const ORDEM_MODELO = ['id', 'nome', 'descricao', 'versao', 'abstrato', 'extends', 'pagina', 'textos', 'margemEnquadramento',
    'campos', 'legenda', 'legendaImagem', 'referencia', 'fontes', 'rodape', 'tabela', 'blocos'];
const ORDEM_PAGINA = ['tamanho', 'orientacao', 'margens', 'grade'];
const ORDEM_MARGENS = ['s', 'i', 'e', 'd'];
const ORDEM_GRADE = ['dx', 'dy', 'visivel', 'snap'];
const ORDEM_CAMPO = ['id', 'rotulo', 'bloco', 'origem', 'opcoes'];
const ORDEM_GRUPO_LEGENDA = ['grupo', 'itens'];
const ORDEM_ITEM_LEGENDA = ['papel', 'simbolo', 'rotulo'];
const ORDEM_TABELA = ['titulo', 'alturaLinha', 'colunas'];
const ORDEM_COLUNA = ['id', 'rotulo', 'w', 'fmt'];
const ORDEM_BLOCO = ['id', 'tipo', 'x', 'y', 'w', 'h', 'props'];

const lista = (v, f) => (Array.isArray(v) ? v.map(f) : v);

function ordenarBloco(b) {
    const o = ordenarChaves(b, ORDEM_BLOCO);
    if (o && o.props) o.props = ordenarChaves(o.props, ((TIPOS[b.tipo] || {}).esquema || []).map(e => e.k));
    return o;
}

export function ordenarModelo(m) {
    const o = ordenarChaves(m, ORDEM_MODELO);
    if (o.pagina) {
        o.pagina = ordenarChaves(o.pagina, ORDEM_PAGINA);
        if (o.pagina.margens) o.pagina.margens = ordenarChaves(o.pagina.margens, ORDEM_MARGENS);
        if (o.pagina.grade) o.pagina.grade = ordenarChaves(o.pagina.grade, ORDEM_GRADE);
    }
    if (o.campos) o.campos = lista(o.campos, c => ordenarChaves(c, ORDEM_CAMPO));
    if (o.legenda) o.legenda = lista(o.legenda, g => {
        const og = ordenarChaves(g, ORDEM_GRUPO_LEGENDA);
        if (og.itens) og.itens = lista(og.itens, i => ordenarChaves(i, ORDEM_ITEM_LEGENDA));
        return og;
    });
    if (o.tabela) {
        o.tabela = ordenarChaves(o.tabela, ORDEM_TABELA);
        if (o.tabela.colunas) o.tabela.colunas = lista(o.tabela.colunas, c => ordenarChaves(c, ORDEM_COLUNA));
    }
    if (o.blocos) o.blocos = lista(o.blocos, ordenarBloco);
    return o;
}

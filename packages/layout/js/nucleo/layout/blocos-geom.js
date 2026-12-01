import { pageDims } from './model.js';

/** Geometria derivada dos blocos (mm na página). Puro. */
export const LEGENDA_IMAGEM_H = 6, TITULO_BLOCO_H = 5, LEGENDA_LOC_H = 6;

/** Retângulo de um bloco de mapa: legenda da imagem embaixo e margem interna para os rótulos da grade;
 *  `mapW`×`mapH` é a área do mapa propriamente dita (define a extensão no terreno em cada escala). */
export function molduraDe(b) {
    const p = b.props || {}, margem = p.rotuloMargem ?? 5, leg = p.legendaImagem === false ? 0 : LEGENDA_IMAGEM_H;
    return { id: b.id, nome: p.nome || b.id, x: b.x, y: b.y, w: b.w, h: b.h, svgH: b.h - leg, legendaAltura: leg, margem,
        mapW: Math.max(1, b.w - 2 * margem), mapH: Math.max(1, b.h - leg - 2 * margem), escalaFixa: p.escala > 0 ? p.escala : 0 };
}
export const molduras = (modelo) => (modelo.blocos || []).filter(b => b.tipo === 'mapa').map(molduraDe);

/** Largura e altura (mm) do mapa de localização dentro do bloco: o que sobra abaixo do título (ele é sempre mostrado) */
export function areaLocalizacao(b, tituloH = TITULO_BLOCO_H) {
    const titulo = ((b.props || {}).titulo ?? 'Localização') !== '';
    return { w: Math.max(5, b.w), h: Math.max(5, b.h - (titulo ? tituloH : 0)) };
}

/** Colunas da tabela por página quando o bloco não define: 3 no A3 (ou maior) e 2 no A4 */
export const colunasAuto = (pagina) => (pagina.tamanho === 'A4' ? 2 : 3);

/** Linhas da tabela que cabem em uma coluna do bloco, largura das colunas etc. */
export function tabelaGeometria(modelo, b) {
    const t = modelo.tabela, gap = 6, tituloH = 9;
    const colunas = Math.max(1, Math.round((b.props && b.props.colunas) || colunasAuto(modelo.pagina)));
    const colW = (b.w - gap * (colunas - 1)) / colunas;
    const porColuna = Math.max(1, Math.floor((b.h - tituloH) / t.alturaLinha) - 1);   // -1: cabeçalho da tabela
    return { x: b.x, y: b.y + tituloH, tituloH, colW, gap, porColuna, colunas, w: b.w };
}

/**
 * Uma tabela por camada, cada uma começando em uma coluna nova, em sequência. A tabela que não cabe numa coluna continua
 * na seguinte; quando as colunas da página acabam, a próxima tabela (ou a continuação) vai para uma nova página.
 * A primeira linha de cada coluna é o título da tabela (nome da camada), por isso cada coluna leva uma linha de dados a menos.
 * @param {{id:string,nome:string,tipo:string,linhas:object[]}[]} tabelas
 * @returns {{tabela:object, linhas:object[], cont:boolean}[][]} páginas de colunas; sempre ao menos uma página
 */
export function paginarTabelas(tabelas, porColuna, colunasPorPagina) {
    const cap = Math.max(1, porColuna - 1), fragmentos = [];
    tabelas.forEach(t => {
        for (let i = 0; i < t.linhas.length; i += cap) fragmentos.push({ tabela: t, linhas: t.linhas.slice(i, i + cap), cont: i > 0 });
    });
    const paginas = [];
    for (let i = 0; i < fragmentos.length; i += colunasPorPagina) paginas.push(fragmentos.slice(i, i + colunasPorPagina));
    return paginas.length ? paginas : [[]];
}
export { pageDims };

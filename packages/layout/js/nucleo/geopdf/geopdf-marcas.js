/**
 * Marcas de registro e marcas de dados, para o GeoPDF: a impressão leva quadradinhos de cor quase igual à do fundo, em
 * posições conhecidas de cada página.
 *  - Registro: quatro nos cantos e quatro no meio das bordas. Ao georreferenciar, confirmam que a impressão foi a 100% e
 *    sem margens, e dão a medida (escala e deslocamento) para achar as outras marcas.
 *  - Dados: uma grade no alto da página que grava, bit a bit, o que o GeoPDF precisa (nucleo/geopdf/geopdf-dados.js): o PDF
 *    impresso carrega tudo, e o georreferenciamento não pede outro arquivo. Conjunto 1 = bit 0, conjunto 2 = bit 1.
 * As marcas têm transparência quase total e não dependem da cor da página.
 */
export const MARCA_MM = 0.8, MARCA_RECUO_MM = 3;
/** Dois conjuntos de marcas, pretos com transparência quase total (2/255 e 3/255): somem sobre qualquer fundo, claro, escuro ou
 *  colorido, e no PDF ficam com uma transparência (`ca`) própria, que o conversor reconhece. O segundo conjunto confirma o primeiro:
 *  um elemento da página que, por coincidência, tenha a transparência de um deles não confirma o outro. */
export const ALFA_MARCA = [2 / 255, 3 / 255];

/** Centros esperados (mm, origem no canto superior esquerdo) dos dois conjuntos: os quatro cantos e os meios das quatro bordas */
export function marcasEsperadas(w, h) {
    const c = MARCA_RECUO_MM + MARCA_MM / 2;
    return [
        [{ x: c, y: c }, { x: w - c, y: c }, { x: c, y: h - c }, { x: w - c, y: h - c }],
        [{ x: w / 2, y: c }, { x: w / 2, y: h - c }, { x: c, y: h / 2 }, { x: w - c, y: h / 2 }]
    ];
}

/** Grade dos dados: linhas de 64 marcas, a 1,5 mm uma da outra, a partir de 8 mm do canto superior esquerdo e uma linha abaixo
 *  das marcas de registro (não encosta nelas). 64 colunas ocupam 96 mm: cabem na largura de qualquer papel do A5 para cima. */
export const DADOS_COLUNAS = 64, DADOS_PASSO_MM = 1.5;

/** Centro (mm) da posição i da grade de dados, linha por linha */
export function posicaoDado(i) {
    const c = MARCA_RECUO_MM + MARCA_MM / 2;
    return { x: c + 8 + (i % DADOS_COLUNAS) * DADOS_PASSO_MM, y: c + (1 + Math.floor(i / DADOS_COLUNAS)) * DADOS_PASSO_MM };
}

const marca = (p, cls) => `<i class="reg ${cls}" style="left:${+(p.x - MARCA_MM / 2).toFixed(3)}mm;top:${+(p.y - MARCA_MM / 2).toFixed(3)}mm"></i>`;

/** HTML das marcas de registro de uma página de w × h mm */
export function marcasHtml(w, h) {
    return marcasEsperadas(w, h).map((conj, k) => conj.map(p => marca(p, 'reg' + (k + 1))).join('')).join('');
}

/** HTML das marcas de dados (bits 0/1, na ordem da grade); a classe `rd` as separa das de registro */
export function marcasDadosHtml(bits) {
    return bits.map((b, i) => marca(posicaoDado(i), (b ? 'reg2' : 'reg1') + ' rd')).join('');
}

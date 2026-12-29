import { addCoordinateTransforms, obterProjecao, Projection, reprojetarImagem, Triangulation } from '../../vendor/ol/ol.min.js';

/**
 * Reprojeção das camadas de imagem para o Web Mercator do mapa, pelo OpenLayers (ol/reproj): a área do bloco é dividida em
 * triângulos, e cada um leva o pedaço correspondente da imagem de origem, com interpolação bilinear, no canvas (sem WebGL).
 * A cola: o sistema da imagem (o do GeoTIFF, ou os pixels da página do GeoPDF) entra como uma projeção do OpenLayers.
 *   criarReprojecao(paraOrigem) → reprojetar(imagem, extensao, bloco, lado) → canvas de lado × lado
 *     paraOrigem([x, y] em Web Mercator) → [x, y] no sistema da imagem (y para cima)
 *     imagem: canvas; extensao: [x0, y0, x1, y1] dela no sistema dela; bloco: [x0, y0, x1, y1] em Web Mercator
 */
/** Erro máximo dos triângulos, em pixels da imagem. O padrão do OpenLayers (0,5) desloca os traços de forma visível; muito menor (0,01) deixa falhas entre eles */
const ERRO_MAXIMO = 0.05;
let ultima = 0;

export function criarReprojecao(paraOrigem) {
    const mercator = obterProjecao('EPSG:3857'), origem = new Projection({ code: 'imagem-' + ++ultima, units: 'm' });
    // só a ida (do mapa para a imagem) é usada na reprojeção
    addCoordinateTransforms(mercator, origem, paraOrigem, () => { throw new Error('Conversão da imagem para o mapa não definida'); });
    return (imagem, extensao, bloco, lado) => {
        const resOrigem = (extensao[2] - extensao[0]) / imagem.width, resBloco = (bloco[2] - bloco[0]) / lado;
        const triangulos = new Triangulation(origem, mercator, bloco, extensao, resOrigem * ERRO_MAXIMO, resBloco);
        return reprojetarImagem(lado, lado, 1, resOrigem, extensao, resBloco, bloco, triangulos, [{ extent: extensao, image: imagem }], 0, false, true, true);
    };
}

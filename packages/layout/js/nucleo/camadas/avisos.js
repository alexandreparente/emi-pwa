import { formatNumberPt } from '#nucleo/geo/coordenadas-formato.js';

/**
 * Aviso sobre os dados de uma camada: tem mais de uma feição. Nada além disso é verificado (sobreposição, polígonos
 * minúsculos, pontos em comum e geometria inválida ficam fora do escopo da extensão). Textos prontos (pt-BR), sem HTML.
 * @param {{features: object[]}} camada
 * @returns {string[]}
 */
export function avisosDaCamada(camada) {
    const feicoes = (camada && camada.features) || [], out = [];
    if (feicoes.length > 1) {
        const nPoly = feicoes.filter(f => f.kind === 'poly').length;
        out.push(`tem ${feicoes.length} feições.` + (nPoly > 1 ? ' A área é a soma das áreas dos polígonos, sem dissolver.' : ''));
    }
    return out;
}

/**
 * Texto do problema de uma camada inválida (geo/geometria.js validarFeicoes), ou '' se ela é válida. Quem carrega a
 * camada recusa a inválida e mostra este texto.
 * @param {{tipo:string, feicao:number, motivo:string, lat:number|null, lon:number|null}[]} problemas
 */
export function textoInvalidez(problemas) {
    if (!problemas.length) return '';
    const um = (p) => `${p.tipo} ${p.feicao}: ${p.motivo}` + (p.lat != null ? ` (perto de ${formatNumberPt(p.lat, 6)}, ${formatNumberPt(p.lon, 6)})` : '');
    return 'geometria inválida: ' + problemas.slice(0, 3).map(um).join('; ') + (problemas.length > 3 ? `; e mais ${problemas.length - 3}` : '') + '.';
}

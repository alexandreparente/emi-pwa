import { ehMultipla, juntarPartes, partesDe } from '../geo/feicoes.js';

/**
 * Separar uma parte de uma feição múltipla (MultiPolygon, MultiLineString ou MultiPoint): só a lista de partes se reparte,
 * sem cálculo geométrico (a geometria de cada parte fica como estava).
 *   separarParte(geometria, i) → { parte: geometria simples (a parte i), resto: as outras partes (simples, se sobrou uma) }
 * Lança Error (mensagem para o usuário) se a geometria não é múltipla ou se não há a parte i. Função pura.
 */
export function separarParte(geom, i) {
    if (!ehMultipla(geom) || geom.coordinates.length < 2) throw new Error('Só uma feição múltipla tem partes a separar.');
    const partes = partesDe(geom);
    if (!(i >= 0 && i < partes.length)) throw new Error('Toque numa das partes da feição.');
    return { parte: partes[i], resto: juntarPartes(partes.filter((_, k) => k !== i)) };
}

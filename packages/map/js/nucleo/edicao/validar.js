import { jsts, poligono } from './jsts.js';
import { deAlbers } from '#nucleo/geo/geometria.js';

/**
 * Validade dos polígonos e multipolígonos (JSTS IsValidOp, em Albers; no multipolígono, partes que se sobrepõem ou que
 * dividem um lado também são inválidas): toda a conferência é do JSTS, aqui só se traduz o motivo.
 *   validarPoligono(geom)   → null (válido) ou { tipo, motivo (texto em português), ponto: [lon, lat] | null }
 * Função pura.
 */

/** Tipos de erro do JSTS (TopologyValidationError) → motivo para o usuário */
const MOTIVOS = {
    0: 'a geometria tem um erro de topologia',
    1: 'há vértices repetidos',
    2: 'um furo está fora do polígono',
    3: 'um furo está dentro de outro furo',
    4: 'o interior do polígono fica dividido em partes',
    5: 'as bordas se cruzam (autointerseção)',
    6: 'o anel cruza a si mesmo (laço)',
    7: 'um contorno está dentro de outro',
    8: 'há anéis repetidos',
    9: 'tem menos de 3 vértices',
    10: 'há uma coordenada inválida',
    11: 'o anel não está fechado',
};
export const POUCOS_VERTICES = 9;

const lonLatDe = (c) => { const [lat, lon] = deAlbers([c.x, c.y]); return [lon, lat]; };

export function validarPoligono(geom) {
    if (!geom || !['Polygon', 'MultiPolygon'].includes(geom.type)) return null;
    let p;
    // o JSTS recusa montar um anel com menos de 4 pontos (3 vértices e o fechamento)
    try { p = poligono(geom); } catch { return { tipo: POUCOS_VERTICES, motivo: MOTIVOS[POUCOS_VERTICES], ponto: (geom.coordinates.flat(geom.type === 'MultiPolygon' ? 2 : 1)[0]) || null }; }
    const op = new (jsts().operation.valid.IsValidOp)(p);
    if (op.isValid()) return null;
    const e = op.getValidationError();
    const c = e.getCoordinate();
    return { tipo: e.getErrorType(), motivo: MOTIVOS[e.getErrorType()] || MOTIVOS[0], ponto: c ? lonLatDe(c) : null };
}

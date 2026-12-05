import { distanciaM } from '../geo/geodesia.js';

/**
 * Regras das leituras do GPS: o que é aproveitado e quando um ponto entra na trilha.
 * Leitura = { lat, lon, precisao (m, raio de 68% informado pelo aparelho), alt, t (ms) }. Funções puras.
 */

/** Leituras com precisão pior que esta (m) são descartadas na trilha */
export const PRECISAO_MAX = 15;

export const leituraBoa = (l) => !!l && Number.isFinite(l.lat) && Number.isFinite(l.lon) && Number.isFinite(l.precisao) && l.precisao <= PRECISAO_MAX;

/** A leitura entra na trilha? Só se é boa e se afastou do último ponto gravado pelo menos `minM` metros (sem rabiscos parado) */
export function entraNaTrilha(ultimo, l, minM = 3) {
    if (!leituraBoa(l)) return false;
    return !ultimo || distanciaM([ultimo.lat, ultimo.lon], [l.lat, l.lon]) >= Math.max(minM, l.precisao / 2);
}

import { distanciaM } from '../geo/geodesia.js';

/**
 * Regras das leituras do GPS: o que é aproveitado, a média de um vértice coletado e quando um ponto entra na trilha.
 * Leitura = { lat, lon, precisao (m, raio de 68% informado pelo aparelho), alt, t (ms) }. Funções puras.
 */

/** Leituras com precisão pior que esta (m) são descartadas na coleta e na trilha */
export const PRECISAO_MAX = 15;

export const leituraBoa = (l) => !!l && Number.isFinite(l.lat) && Number.isFinite(l.lon) && Number.isFinite(l.precisao) && l.precisao <= PRECISAO_MAX;

/**
 * Vértice coletado: média das leituras boas, ponderada pelo inverso do quadrado da precisão (a leitura melhor pesa mais).
 * @returns {{ lat, lon, precisao, dispersaoM, n } | null} precisao: a média das informadas; dispersaoM: distância média das
 *   leituras ao ponto médio (o quanto elas variaram)
 */
export function mediaLeituras(leituras) {
    const boas = leituras.filter(leituraBoa);
    if (!boas.length) return null;
    let sp = 0, lat = 0, lon = 0;
    for (const l of boas) { const p = 1 / Math.max(l.precisao, 0.5) ** 2; sp += p; lat += l.lat * p; lon += l.lon * p; }
    lat /= sp; lon /= sp;
    const dispersaoM = boas.reduce((s, l) => s + distanciaM([l.lat, l.lon], [lat, lon]), 0) / boas.length;
    return { lat, lon, precisao: boas.reduce((s, l) => s + l.precisao, 0) / boas.length, dispersaoM, n: boas.length };
}

/** A leitura entra na trilha? Só se é boa e se afastou do último ponto gravado pelo menos `minM` metros (sem rabiscos parado) */
export function entraNaTrilha(ultimo, l, minM = 3) {
    if (!leituraBoa(l)) return false;
    return !ultimo || distanciaM([ultimo.lat, ultimo.lon], [l.lat, l.lon]) >= Math.max(minM, l.precisao / 2);
}

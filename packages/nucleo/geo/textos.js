import { formatDms, formatNumberPt } from './coordenadas-formato.js';
import { toUtm } from './utm.js';
import { CASAS_PADRAO } from './casas-decimais.js';

/**
 * Textos das medidas e coordenadas (telas do EMIMap; lista Dados e tabelas do EMILayout), no formato e com as casas
 * decimais (`casas`) de Configurações > Unidades. Funções puras.
 */

/** Latitude ou longitude (`eixo`: 'lat' | 'lon'): "-7,123456°" (decimal) ou "7°07'24,44"S" (gms) */
export const textoGrau = (v, eixo, formato = 'decimal', casas = CASAS_PADRAO[formato]) => (formato === 'gms' ? formatDms(v, eixo, { dec: casas }) : formatNumberPt(v, casas) + '°');

/** "-7,123456°, -34,567890°" (decimal) ou "7°07'24,44"S, 34°34'04,40"W" (gms); latitude primeiro */
export function textoCoordenada(lat, lon, formato = 'decimal', casas = CASAS_PADRAO[formato]) {
    return textoGrau(lat, 'lat', formato, casas) + ', ' + textoGrau(lon, 'lon', formato, casas);
}

/** Para copiar: sempre decimal com ponto ("-7.123456, -34.567890"), o que os outros programas leem */
export const coordenadaParaCopiar = (lat, lon) => lat.toFixed(6) + ', ' + lon.toFixed(6);

/** "UTM 25S 290.123 E 9.212.345 N" (zona do próprio ponto) */
export function textoUtm(lat, lon) {
    const u = toUtm(lat, lon);
    return `UTM ${u.zone}${u.south ? 'S' : 'N'} ${formatNumberPt(u.e, 0)} E ${formatNumberPt(u.n, 0)} N`;
}

/** Área: "12,35 ha" ou "123.456,78 m²"; com `ambas`, a outra unidade entre parênteses */
export function textoArea(m2, unidade = 'ha', ambas = true, casas = CASAS_PADRAO.area) {
    const ha = formatNumberPt(m2 / 1e4, casas) + ' ha', m = formatNumberPt(m2, casas) + ' m²';
    const [a, b] = unidade === 'm2' ? [m, ha] : [ha, m];
    return ambas ? `${a} (${b})` : a;
}

/** Distância na unidade de comprimento das Configurações: 'm' ("123,45 m"), 'km' ("0,12 km") ou 'auto' (metros e, de
 *  10 km para cima, quilômetros) */
export function textoDistancia(m, unidade = 'auto', casas = CASAS_PADRAO.comprimento) {
    const km = unidade === 'km' || (unidade === 'auto' && m >= 10000);
    return km ? formatNumberPt(m / 1000, casas) + ' km' : formatNumberPt(m, casas) + ' m';
}

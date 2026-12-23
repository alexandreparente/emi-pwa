import { formatDms, formatNumberPt } from '#nucleo/geo/coordenadas-formato.js';
import { toUtm } from '#nucleo/geo/utm.js';

/**
 * Textos das medidas e coordenadas mostradas na tela (painel da seleção e rodapé do GPS), no formato escolhido em
 * Configurações > Unidades. Funções puras.
 */

/** "-7,123456°, -34,567890°" (decimal) ou "7°07'24,44"S, 34°34'04,40"W" (gms); latitude primeiro */
export function textoCoordenada(lat, lon, formato = 'decimal') {
    if (formato === 'gms') return formatDms(lat, 'lat') + ', ' + formatDms(lon, 'lon');
    return formatNumberPt(lat, 6) + '°, ' + formatNumberPt(lon, 6) + '°';
}

/** Para copiar: sempre decimal com ponto ("-7.123456, -34.567890"), o que os outros programas leem */
export const coordenadaParaCopiar = (lat, lon) => lat.toFixed(6) + ', ' + lon.toFixed(6);

/** "UTM 25S 290.123 E 9.212.345 N" (zona do próprio ponto) */
export function textoUtm(lat, lon) {
    const u = toUtm(lat, lon);
    return `UTM ${u.zone}${u.south ? 'S' : 'N'} ${formatNumberPt(u.e, 0)} E ${formatNumberPt(u.n, 0)} N`;
}

/** Área: "12,3456 ha" ou "123.456,78 m²"; com `ambas`, a outra unidade entre parênteses */
export function textoArea(m2, unidade = 'ha', ambas = true) {
    const ha = formatNumberPt(m2 / 1e4, 4) + ' ha', m = formatNumberPt(m2, 2) + ' m²';
    const [a, b] = unidade === 'm2' ? [m, ha] : [ha, m];
    return ambas ? `${a} (${b})` : a;
}

/** Distância na unidade de comprimento das Configurações: 'm' ("123,45 m"), 'km' ("0,123 km") ou 'auto' (metros e, de
 *  10 km para cima, quilômetros) */
export function textoDistancia(m, unidade = 'auto') {
    const km = unidade === 'km' || (unidade === 'auto' && m >= 10000);
    return km ? formatNumberPt(m / 1000, 3) + ' km' : formatNumberPt(m, 2) + ' m';
}

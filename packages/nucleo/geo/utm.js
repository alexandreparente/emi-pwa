import { DEF_SIRGAS, defUtm } from '../raster/crs.js';

/**
 * Coordenadas UTM em SIRGAS 2000 (GRS80; o WGS 84 é igual para esta finalidade), pelo proj4 (lido de `globalThis.proj4`;
 * Transversa de Mercator estendida, a mesma série do PROJ). Aqui ficam só a escolha da zona e o formato dos valores.
 * Funções puras, sem DOM.
 */

/** Zona UTM (1–60) de uma longitude */
export function utmZone(lon) {
    return Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
}

/** Conversor do proj4 de cada zona e hemisfério, criado uma vez */
const conversores = new Map();
function conversor(zone, south) {
    const chave = zone + (south ? 'S' : 'N');
    if (!conversores.has(chave)) {
        if (!globalThis.proj4) throw new Error('Biblioteca proj4 não carregada');
        conversores.set(chave, globalThis.proj4(DEF_SIRGAS, defUtm(zone, south, 'sirgas2000')));
    }
    return conversores.get(chave);
}

/**
 * Geográficas → UTM.
 * @param {number} lat graus
 * @param {number} lon graus
 * @param {number} [zone] zona (padrão: a da longitude)
 * @returns {{e:number, n:number, zone:number, south:boolean}}
 */
export function toUtm(lat, lon, zone = utmZone(lon)) {
    const south = lat < 0, [e, n] = conversor(zone, south).forward([lon, lat]);
    return { e, n, zone, south };
}

/** UTM → geográficas. @returns {{lat:number, lon:number}} */
export function fromUtm(e, n, zone, south = true) {
    const [lon, lat] = conversor(zone, south).inverse([e, n]);
    return { lat, lon };
}

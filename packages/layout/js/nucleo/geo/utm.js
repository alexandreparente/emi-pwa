/**
 * Projeção UTM (Transversa de Mercator) sobre o elipsoide GRS80 (SIRGAS 2000; igual ao WGS84
 * para esta finalidade). Série de Krüger (Karney, 2011) até a 4ª ordem: erro abaixo de 1 mm
 * dentro da zona. Funções puras, sem DOM.
 */
const A = 6378137;
const F = 1 / 298.257222101;
const K0 = 0.9996;
const E0 = 500000;
const N0_SUL = 10000000;

const n = F / (2 - F);
const n2 = n * n, n3 = n2 * n, n4 = n3 * n;
const AA = A / (1 + n) * (1 + n2 / 4 + n4 / 64);
const ALPHA = [
    n / 2 - 2 * n2 / 3 + 5 * n3 / 16 + 41 * n4 / 180,
    13 * n2 / 48 - 3 * n3 / 5 + 557 * n4 / 1440,
    61 * n3 / 240 - 103 * n4 / 140,
    49561 * n4 / 161280
];
const BETA = [
    n / 2 - 2 * n2 / 3 + 37 * n3 / 96 - n4 / 360,
    n2 / 48 + n3 / 15 - 437 * n4 / 1440,
    17 * n3 / 480 - 37 * n4 / 840,
    4397 * n4 / 161280
];
const DELTA = [
    2 * n - 2 * n2 / 3 - 2 * n3 + 116 * n4 / 45,
    7 * n2 / 3 - 8 * n3 / 5 - 227 * n4 / 45,
    56 * n3 / 15 - 136 * n4 / 35,
    4279 * n4 / 630
];

const rad = (d) => d * Math.PI / 180;
const deg = (r) => r * 180 / Math.PI;

/** Zona UTM (1–60) de uma longitude */
export function utmZone(lon) {
    return Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
}

/** Meridiano central da zona, em graus */
export const centralMeridian = (zone) => zone * 6 - 183;

/**
 * Geográficas → UTM.
 * @param {number} lat graus
 * @param {number} lon graus
 * @param {number} [zone] zona (padrão: a da longitude)
 * @returns {{e:number, n:number, zone:number, south:boolean}}
 */
export function toUtm(lat, lon, zone = utmZone(lon)) {
    const phi = rad(lat), lam = rad(lon - centralMeridian(zone));
    const sp = Math.sin(phi);
    const c = 2 * Math.sqrt(n) / (1 + n);
    const t = Math.sinh(Math.atanh(sp) - c * Math.atanh(c * sp));
    const xi0 = Math.atan2(t, Math.cos(lam));
    const eta0 = Math.atanh(Math.sin(lam) / Math.sqrt(1 + t * t));
    let xi = xi0, eta = eta0;
    ALPHA.forEach((a, i) => {
        const j = 2 * (i + 1);
        xi += a * Math.sin(j * xi0) * Math.cosh(j * eta0);
        eta += a * Math.cos(j * xi0) * Math.sinh(j * eta0);
    });
    const south = lat < 0;
    return { e: E0 + K0 * AA * eta, n: (south ? N0_SUL : 0) + K0 * AA * xi, zone, south };
}

/** UTM → geográficas. @returns {{lat:number, lon:number}} */
export function fromUtm(e, nn, zone, south = true) {
    const xi = (nn - (south ? N0_SUL : 0)) / (K0 * AA), eta = (e - E0) / (K0 * AA);
    let xi0 = xi, eta0 = eta;
    BETA.forEach((b, i) => {
        const j = 2 * (i + 1);
        xi0 -= b * Math.sin(j * xi) * Math.cosh(j * eta);
        eta0 -= b * Math.cos(j * xi) * Math.sinh(j * eta);
    });
    const chi = Math.asin(Math.sin(xi0) / Math.cosh(eta0));
    let phi = chi;
    DELTA.forEach((d, i) => { phi += d * Math.sin(2 * (i + 1) * chi); });
    const lam = Math.atan2(Math.sinh(eta0), Math.cos(xi0));
    return { lat: deg(phi), lon: centralMeridian(zone) + deg(lam) };
}

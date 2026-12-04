/**
 * Distâncias no elipsoide GRS80 (o do SIRGAS 2000, praticamente igual ao WGS84), pelo problema inverso de Karney, com a
 * GeographicLib (vendor/geographiclib, lida de `globalThis.geodesic`): precisão de nanômetros, sem falhar em pontos quase
 * antípodas. Usadas no GPS e, no método elipsoidal (o padrão), nos comprimentos e perímetros (nucleo/geo/medicao.js).
 * Coordenadas [lat, lon] em graus. Funções puras.
 *
 *   distanciaM(a, b) → m       comprimentoM(coords) → m       perimetroM(rings) → m       elipsoide() → Geodesic (GRS80)
 */
const A = 6378137, F = 1 / 298.257222101;
let geod = null;

/** O elipsoide GRS80 da GeographicLib (criado uma vez) */
export function elipsoide() {
    if (geod) return geod;
    const g = globalThis.geodesic;
    if (!g) throw new Error('Biblioteca geographiclib não carregada');
    return (geod = new g.Geodesic.Geodesic(A, F));
}

/** Distância geodésica (m) entre dois pontos [lat, lon] */
export function distanciaM([lat1, lon1], [lat2, lon2]) {
    if (lat1 === lat2 && lon1 === lon2) return 0;
    return elipsoide().Inverse(lat1, lon1, lat2, lon2, globalThis.geodesic.Geodesic.DISTANCE).s12;
}

/** Comprimento (m) de uma linha [[lat, lon], …] */
export function comprimentoM(coords) {
    let s = 0;
    for (let i = 1; i < coords.length; i++) s += distanciaM(coords[i - 1], coords[i]);
    return s;
}

/** Anel fechado (o último ponto repete o primeiro) */
export function fechar(anel) {
    if (anel.length < 2) return anel;
    const p = anel[0], u = anel[anel.length - 1];
    return p[0] === u[0] && p[1] === u[1] ? anel : [...anel, p];
}

/** Perímetro (m) de um polígono: soma dos anéis (externo e furos, como no QGIS), cada um fechado */
export const perimetroM = (rings) => rings.reduce((s, anel) => s + (anel.length < 2 ? 0 : comprimentoM(fechar(anel))), 0);

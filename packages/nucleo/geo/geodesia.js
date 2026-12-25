/**
 * Distâncias no elipsoide GRS80 (o do SIRGAS 2000, praticamente igual ao WGS84), pelo problema inverso de Karney, com a
 * GeographicLib (vendor/geographiclib, lida de `globalThis.geodesic`): precisão de nanômetros, sem falhar em pontos quase
 * antípodas. No EMIMap, no GPS e, no método elipsoidal (o padrão), nos comprimentos e perímetros (js/nucleo/geo/medicao.js); no
 * EMILayout, no comprimento das linhas (lista Dados e tabela).
 * Coordenadas [lat, lon] em graus. Funções puras.
 *
 *   distanciaM(a, b, nome?) → m       comprimentoM(coords) → m       perimetroM(rings) → m
 *   elipsoide(nome = 'grs80') → Geodesic: 'grs80' (SIRGAS 2000) ou 'wgs84' (WGS 84)
 */
/** Semieixo maior e achatamento: GRS80 (SIRGAS 2000) e WGS 84 */
const ELIPSOIDES = { grs80: [6378137, 1 / 298.257222101], wgs84: [6378137, 1 / 298.257223563] };
const criados = new Map();

/** O elipsoide da GeographicLib (cada um criado uma vez) */
export function elipsoide(nome = 'grs80') {
    const chave = ELIPSOIDES[nome] ? nome : 'grs80';
    if (criados.has(chave)) return criados.get(chave);
    const g = globalThis.geodesic;
    if (!g) throw new Error('Biblioteca geographiclib não carregada');
    const geod = new g.Geodesic.Geodesic(...ELIPSOIDES[chave]);
    criados.set(chave, geod);
    return geod;
}

/** Distância geodésica (m) entre dois pontos [lat, lon], no elipsoide `nome` (GRS80 por padrão) */
export function distanciaM([lat1, lon1], [lat2, lon2], nome) {
    if (lat1 === lat2 && lon1 === lon2) return 0;
    return elipsoide(nome).Inverse(lat1, lon1, lat2, lon2, globalThis.geodesic.Geodesic.DISTANCE).s12;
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

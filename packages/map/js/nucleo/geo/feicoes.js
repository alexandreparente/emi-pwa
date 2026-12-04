import { parseGeoJson } from '../vector/readers.js';
import { analisarPoligonos } from './geometria.js';
import { medidorDe } from './medicao.js';

/**
 * Feições do EMIMap: conversão entre GeoJSON (o formato do desenho, da gravação e da exportação: [lon, lat]) e o formato dos
 * leitores e da geometria comum ({ kind, rings | coords | c }, com [lat, lon]), e as medidas de uma feição.
 * Área, perímetro e comprimento pelo método escolhido em Configurações > Medições (geo/medicao.js; padrão: área plana em
 * Albers, a do EMILayout, e comprimentos elipsoidais); ponto na superfície: JSTS em Albers (geo/geometria.js).
 */

/** Geometria GeoJSON → feições no formato dos leitores (um MultiPolygon vira várias) */
export const daGeometria = (geometry) => parseGeoJson({ type: 'Feature', geometry, properties: {} });

/** Feição no formato dos leitores → geometria GeoJSON */
export function paraGeometria(f) {
    const ll = ([lat, lon]) => [lon, lat];
    if (f.kind === 'point') return { type: 'Point', coordinates: ll(f.c) };
    if (f.kind === 'line') return { type: 'LineString', coordinates: f.coords.map(ll) };
    return { type: 'Polygon', coordinates: f.rings.map(r => { const a = r.map(ll); return [...a, a[0]]; }) };
}

/**
 * Medidas de uma geometria GeoJSON, com o medidor de geo/medicao.js (sem ele, o padrão).
 * @returns {{ tipo: 'poligono'|'linha'|'ponto', areaM2?: number, perimetroM?: number, comprimentoM?: number, ponto: number[]|null }}
 *   ponto: [lat, lon] (no polígono, o ponto na superfície; na linha, null)
 */
export function medir(geometry, medidor = medidorDe(null)) {
    const fs = daGeometria(geometry);
    const k = fs[0].kind;
    if (k === 'point') return { tipo: 'ponto', ponto: fs[0].c };
    if (k === 'line') return { tipo: 'linha', comprimentoM: fs.reduce((s, f) => s + medidor.comprimento(f.coords), 0), ponto: null };
    return { tipo: 'poligono', areaM2: medidor.area(fs), perimetroM: fs.reduce((s, f) => s + medidor.perimetro(f.rings), 0), ponto: analisarPoligonos(fs).pontoSuperficie };
}

import { parseGeoJson } from '#nucleo/vector/readers.js';
import { analisarPoligonos } from '#nucleo/geo/geometria.js';
import { medidorDe } from './medicao.js';

/**
 * Feições do EMIMap: conversão entre GeoJSON (o formato do desenho, da gravação e da exportação: [lon, lat]) e o formato dos
 * leitores e da geometria comum ({ kind, rings | coords | c }, com [lat, lon]), e as medidas de uma feição.
 * Área, perímetro e comprimento pelo método escolhido em Configurações > Medições (geo/medicao.js; padrão: área plana em
 * Albers, a do EMILayout, e comprimentos elipsoidais); ponto na superfície: JSTS em Albers (geo/geometria.js).
 */

/** Tipo de geometria GeoJSON (simples ou múltipla) → tipo da feição: 'poligono', 'linha' ou 'ponto' */
export const tipoDaGeometria = (type) => ({ Polygon: 'poligono', MultiPolygon: 'poligono', LineString: 'linha', MultiLineString: 'linha', Point: 'ponto', MultiPoint: 'ponto' })[type] || null;

/** A geometria é múltipla (MultiPolygon, MultiLineString ou MultiPoint)? */
export const ehMultipla = (g) => !!g && /^Multi/.test(g.type);

/** Partes simples de uma geometria GeoJSON (a simples é a própria): [{ type: 'Polygon' | 'LineString' | 'Point', coordinates }] */
export function partesDe(g) {
    if (!ehMultipla(g)) return [g];
    const type = g.type.slice(5);
    return g.coordinates.map(coordinates => ({ type, coordinates }));
}

/** Partes simples → geometria GeoJSON: a simples, com uma parte; a múltipla do tipo, com duas ou mais */
export function juntarPartes(partes) {
    if (partes.length === 1) return partes[0];
    return { type: 'Multi' + partes[0].type, coordinates: partes.map(p => p.coordinates) };
}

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

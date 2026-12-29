import { KML } from '../vendor/ol-kml/ol-kml.min.js';
import { kmlFromKmz } from './kmz-leitor.js';
import { gpkgParaGeoJson } from './gpkg.js';
import { DEF_GEO, defEpsg, epsgDoGeoJson } from '../raster/crs.js';

/**
 * Leitores de arquivos vetoriais. Todos devolvem feições normalizadas:
 *   { kind: 'poly',  name, layer, rings: [[ [lat, lon], … ], …] }   (1º anel = externo, demais = furos)
 *   { kind: 'line',  name, layer, coords: [[lat, lon], …] }
 *   { kind: 'point', name, layer, c: [lat, lon] }
 * O anel é devolvido sem o ponto final repetido. Cada feição leva também `attrs`, os atributos do arquivo (texto, número ou
 * verdadeiro/falso), sem o nome e a camada: no KML, o ExtendedData (Data/value e SchemaData/SimpleData); no GeoJSON, as
 * propriedades simples; no GPKG, as colunas da tabela. A camada (layer) é a do GeoJSON ou do GPKG; no KML, o nome do arquivo.
 */

function openRing(r) {
    const a = r.slice();
    if (a.length > 1 && a[0][0] === a[a.length - 1][0] && a[0][1] === a[a.length - 1][1]) a.pop();
    return a;
}

/** Põe em `out` as feições normalizadas de uma geometria GeoJSON; as partes de uma múltipla levam os mesmos `dados` ({ name, layer, attrs }).
 *  ll: coordenada do arquivo → [lat, lon] */
function partes(g, dados, ll, out) {
    if (!g) return;
    const t = g.type, c = g.coordinates;
    const poligono = (aneis) => out.push({ kind: 'poly', ...dados, rings: aneis.map(r => openRing(r.map(ll))) });
    if (t === 'Point') out.push({ kind: 'point', ...dados, c: ll(c) });
    else if (t === 'MultiPoint') c.forEach(p => out.push({ kind: 'point', ...dados, c: ll(p) }));
    else if (t === 'LineString') out.push({ kind: 'line', ...dados, coords: c.map(ll) });
    else if (t === 'MultiLineString') c.forEach(l => out.push({ kind: 'line', ...dados, coords: l.map(ll) }));
    else if (t === 'Polygon') poligono(c);
    else if (t === 'MultiPolygon') c.forEach(poligono);
    else if (t === 'GeometryCollection') g.geometries.forEach(x => partes(x, dados, ll, out));
}

/** Atributos simples das propriedades de uma feição GeoJSON, sem o nome (name/nome) e a camada (layer/camada) */
function dadosGeoJson(p) {
    const a = {};
    Object.entries(p).forEach(([k, v]) => {
        if (/^(name|nome)$/i.test(k) || k === 'layer' || k === 'camada') return;
        if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) a[k] = v;
    });
    return a;
}

/** O que se lê de um Placemark: o resto (descrição, estilo, visibilidade...) o OpenLayers misturaria aos atributos */
const DO_PLACEMARK = ['name', 'ExtendedData', 'Point', 'LineString', 'Polygon', 'MultiGeometry', 'Track', 'MultiTrack'];
/** Geometria do OpenLayers → GeoJSON */
const paraGeoJson = (g) => (g.getType() === 'GeometryCollection' ? { type: g.getType(), geometries: g.getGeometriesArray().map(paraGeoJson) } : { type: g.getType(), coordinates: g.getCoordinates() });

/** KML, pelo leitor do OpenLayers: pontos, linhas, polígonos, MultiGeometry e trilhas (gx:Track, como linha). O nome é o <name> ou,
 *  sem ele, o dado name/nome */
export function parseKml(text, fileName = 'KML') {
    // o OpenLayers só reconhece até o KML 2.2; o 2.3 é lido como 2.2, sem o que ele acrescentou
    const xml = String(text).replace(/^\uFEFF/, '').replace(/(\sxmlns(?::[\w.-]+)?\s*=\s*["']http:\/\/www\.opengis\.net\/kml\/2\.)3(?=["'])/g, (_, inicio) => inicio + '2');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('arquivo XML/KML inválido');
    doc.querySelectorAll('Placemark > *').forEach(e => { if (!DO_PLACEMARK.includes(e.localName)) e.remove(); });
    doc.querySelectorAll('Data > displayName').forEach(e => e.remove());   // com ele, o valor viria num objeto
    const features = [];
    new KML({ extractStyles: false }).readFeatures(doc).forEach(f => {
        const { geometry, ...p } = f.getProperties(), attrs = {};
        let name = p.name || '';
        Object.entries(p).forEach(([k, v]) => {
            if (!/^(name|nome)$/i.test(k)) attrs[k] = (v ?? '').trim();
            else if (!name) name = v || '';
        });
        if (geometry) partes(paraGeoJson(geometry), { name: name.trim(), layer: fileName, attrs }, (c) => [c[1], c[0]], features);
    });
    const validas = features.filter(f => (f.kind === 'point' ? f.c.every(Number.isFinite) : f.kind === 'line' ? f.coords.length > 1 : f.rings[0]?.length > 2));
    validas.forEach(f => { if (f.rings) f.rings = f.rings.filter(r => r.length > 2); });
    if (!validas.length) throw new Error('O KML não tem pontos, linhas ou polígonos.');
    return validas;
}

/** Conversor das coordenadas de um GeoJSON com crs (o formato antigo, de 2008) para longitude e latitude WGS 84, pelo
 *  proj4; sem crs (RFC 7946: já em WGS 84), null */
function conversorDoGeoJson(crs) {
    const epsg = epsgDoGeoJson(crs);
    if (epsg == null) return null;
    const def = defEpsg(epsg);
    if (!def) throw new Error(`Sistema de coordenadas do GeoJSON não reconhecido (EPSG:${epsg}).`);
    if (!globalThis.proj4) throw new Error('Biblioteca proj4 não carregada.');
    const pr = globalThis.proj4(def, DEF_GEO);
    return (c) => pr.forward([c[0], c[1]]);
}

/** GeoJSON (Feature, FeatureCollection ou geometria) em coordenadas geográficas [lon, lat]; com crs (GeoJSON antigo, por
 *  exemplo em SIRGAS 2000 / UTM), convertido pelo proj4 */
export function parseGeoJson(text, fileName = 'GeoJSON') {
    const gj = typeof text === 'string' ? JSON.parse(text) : text;
    const out = [];
    const conv = conversorDoGeoJson(gj && gj.crs);
    const ll = conv ? (p) => { const [x, y] = conv(p); return [y, x]; } : (p) => [p[1], p[0]];
    const feat = (f) => {
        const p = f.properties || {};
        const chaveNome = ['name', 'nome'].find(k => p[k] != null) || Object.keys(p).find(k => /^(name|nome)$/i.test(k) && p[k] != null);
        partes(f.geometry, { name: String(chaveNome ? p[chaveNome] : ''), layer: String(p.layer ?? p.camada ?? fileName), attrs: dadosGeoJson(p) }, ll, out);
    };
    if (gj.type === 'FeatureCollection') (gj.features || []).forEach(feat);
    else if (gj.type === 'Feature') feat(gj);
    else partes(gj, { name: '', layer: fileName, attrs: {} }, ll, out);
    if (!out.length) throw new Error('O GeoJSON não tem pontos, linhas ou polígonos.');
    return out;
}

/** Escolhe o leitor pelo nome do arquivo (o GeoJSON e o GPKG também aceitam o objeto já montado) */
export function parseVector(text, fileName) {
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    if (ext === 'kml' || ext === 'kmz') return parseKml(text, fileName.replace(/\.[^.]+$/, ''));
    if (ext === 'geojson' || ext === 'json' || ext === 'gpkg') return parseGeoJson(text, fileName.replace(/\.[^.]+$/, ''));
    throw new Error('Formato não suportado: ' + ext + ' (use KML, KMZ, GeoJSON ou GPKG)');
}

/**
 * Lê um File (KML, KMZ, GeoJSON ou GPKG) e devolve o texto vetorial e as feições. No KMZ o texto devolvido
 * é o do .kml de dentro e no GPKG é o GeoJSON convertido (é ele que as definições gravam).
 * @param {File} file
 * @param {() => Promise<object>} carregarGeopackage bibliotecas do GPKG, pedidas só para ele (plataforma/catalogos/geopackage.js)
 */
export async function readVectorFile(file, carregarGeopackage) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'gpkg') {
        // as feições saem do objeto, sem reler o texto: numa camada grande, reler era a etapa mais lenta da abertura
        const geojson = gpkgParaGeoJson(await file.arrayBuffer(), await carregarGeopackage());
        return { text: JSON.stringify(geojson), features: parseVector(geojson, file.name) };
    }
    const text = ext === 'kmz' ? await kmlFromKmz(await file.arrayBuffer()) : await file.text();
    return { text, features: parseVector(text, file.name) };
}

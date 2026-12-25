import { child, descendants, parseXml, textOf } from './xml.js';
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
 * propriedades simples; no GPKG, as colunas da tabela.
 */

function openRing(r) {
    const a = r.slice();
    if (a.length > 1 && a[0][0] === a[a.length - 1][0] && a[0][1] === a[a.length - 1][1]) a.pop();
    return a;
}

const coordsKml = (txt) => txt.replace(/\s*,\s*/g, ',').trim().split(/\s+/).map(t => t.split(',').map(Number))
    .filter(a => a.length >= 2 && isFinite(a[0]) && isFinite(a[1])).map(a => [a[1], a[0]]);

/** Nome e atributos de um Placemark: o <name> (ou, sem ele, o dado name/nome) e o ExtendedData (Data name/value e
 * SchemaData/SimpleData), na ordem do arquivo, sem o nome */
function dadosKml(pm) {
    const a = {};
    descendants(pm, 'ExtendedData').forEach(ed => {
        descendants(ed, 'Data').forEach(d => { if (d.attrs.name) a[d.attrs.name] = textOf(d, 'value'); });
        descendants(ed, 'SimpleData').forEach(d => { if (d.attrs.name) a[d.attrs.name] = d.text.trim(); });
    });
    let name = textOf(pm, 'name');
    Object.keys(a).filter(k => /^(name|nome)$/i.test(k)).forEach(k => { if (!name) name = a[k]; delete a[k]; });
    return { name, attrs: a };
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

/** KML: Point, LineString, Polygon e MultiGeometry; a camada é a pasta (Folder) mais próxima */
export function parseKml(text, fileName = 'KML') {
    const root = parseXml(text);
    const features = [];
    const walk = (node, layer) => {
        node.children.forEach(c => {
            if (c.tag === 'Folder' || c.tag === 'Document') {
                walk(c, textOf(c, 'name') || layer);
            } else if (c.tag === 'Placemark') {
                const { name, attrs } = dadosKml(c);
                descendants(c, 'Point').forEach(g => { const k = coordsKml(textOf(g, 'coordinates')); if (k.length) features.push({ kind: 'point', name, layer, attrs, c: k[0] }); });
                descendants(c, 'LineString').forEach(g => { const k = coordsKml(textOf(g, 'coordinates')); if (k.length > 1) features.push({ kind: 'line', name, layer, attrs, coords: k }); });
                descendants(c, 'Polygon').forEach(g => {
                    const outer = child(g, 'outerBoundaryIs'), inner = g.children.filter(x => x.tag === 'innerBoundaryIs');
                    const ring = (b) => { const lr = b && child(b, 'LinearRing'); return lr ? openRing(coordsKml(textOf(lr, 'coordinates'))) : null; };
                    const rings = [ring(outer), ...inner.map(ring)].filter(r => r && r.length > 2);
                    if (rings.length) features.push({ kind: 'poly', name, layer, attrs, rings });
                });
            } else if (c.children.length) {
                walk(c, layer);
            }
        });
    };
    walk(root, fileName);
    if (!features.length) throw new Error('O KML não tem pontos, linhas ou polígonos.');
    return features;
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
    const geom = (g, name, layer, attrs = {}) => {
        if (!g) return;
        const t = g.type, c = g.coordinates;
        if (t === 'Point') out.push({ kind: 'point', name, layer, attrs, c: ll(c) });
        else if (t === 'MultiPoint') c.forEach(p => out.push({ kind: 'point', name, layer, attrs, c: ll(p) }));
        else if (t === 'LineString') out.push({ kind: 'line', name, layer, attrs, coords: c.map(ll) });
        else if (t === 'MultiLineString') c.forEach(l => out.push({ kind: 'line', name, layer, attrs, coords: l.map(ll) }));
        else if (t === 'Polygon') out.push({ kind: 'poly', name, layer, attrs, rings: c.map(r => openRing(r.map(ll))) });
        else if (t === 'MultiPolygon') c.forEach(pg => out.push({ kind: 'poly', name, layer, attrs, rings: pg.map(r => openRing(r.map(ll))) }));
        else if (t === 'GeometryCollection') g.geometries.forEach(x => geom(x, name, layer, attrs));
    };
    const feat = (f) => {
        const p = f.properties || {};
        const chaveNome = ['name', 'nome'].find(k => p[k] != null) || Object.keys(p).find(k => /^(name|nome)$/i.test(k) && p[k] != null);
        geom(f.geometry, String(chaveNome ? p[chaveNome] : ''), String(p.layer ?? p.camada ?? fileName), dadosGeoJson(p));
    };
    if (gj.type === 'FeatureCollection') (gj.features || []).forEach(feat);
    else if (gj.type === 'Feature') feat(gj);
    else geom(gj, '', fileName);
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

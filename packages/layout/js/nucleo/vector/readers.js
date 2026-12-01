import { child, descendants, parseXml, textOf } from './xml.js';
import { kmlFromKmz } from './zip.js';
import { gpkgParaGeoJson } from './gpkg.js';

/**
 * Leitores de arquivos vetoriais. Todos devolvem feições normalizadas:
 *   { kind: 'poly',  name, layer, rings: [[ [lat, lon], … ], …] }   (1º anel = externo, demais = furos)
 *   { kind: 'line',  name, layer, coords: [[lat, lon], …] }
 *   { kind: 'point', name, layer, c: [lat, lon] }
 * O anel é devolvido sem o ponto final repetido.
 */

function openRing(r) {
    const a = r.slice();
    if (a.length > 1 && a[0][0] === a[a.length - 1][0] && a[0][1] === a[a.length - 1][1]) a.pop();
    return a;
}

const coordsKml = (txt) => txt.replace(/\s*,\s*/g, ',').trim().split(/\s+/).map(t => t.split(',').map(Number))
    .filter(a => a.length >= 2 && isFinite(a[0]) && isFinite(a[1])).map(a => [a[1], a[0]]);

/** KML: Point, LineString, Polygon e MultiGeometry; a camada é a pasta (Folder) mais próxima */
export function parseKml(text, fileName = 'KML') {
    const root = parseXml(text);
    const features = [];
    const walk = (node, layer) => {
        node.children.forEach(c => {
            if (c.tag === 'Folder' || c.tag === 'Document') {
                walk(c, textOf(c, 'name') || layer);
            } else if (c.tag === 'Placemark') {
                const name = textOf(c, 'name');
                descendants(c, 'Point').forEach(g => { const k = coordsKml(textOf(g, 'coordinates')); if (k.length) features.push({ kind: 'point', name, layer, c: k[0] }); });
                descendants(c, 'LineString').forEach(g => { const k = coordsKml(textOf(g, 'coordinates')); if (k.length > 1) features.push({ kind: 'line', name, layer, coords: k }); });
                descendants(c, 'Polygon').forEach(g => {
                    const outer = child(g, 'outerBoundaryIs'), inner = g.children.filter(x => x.tag === 'innerBoundaryIs');
                    const ring = (b) => { const lr = b && child(b, 'LinearRing'); return lr ? openRing(coordsKml(textOf(lr, 'coordinates'))) : null; };
                    const rings = [ring(outer), ...inner.map(ring)].filter(r => r && r.length > 2);
                    if (rings.length) features.push({ kind: 'poly', name, layer, rings });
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

/** GeoJSON (Feature, FeatureCollection ou geometria) em coordenadas geográficas [lon, lat] */
export function parseGeoJson(text, fileName = 'GeoJSON') {
    const gj = typeof text === 'string' ? JSON.parse(text) : text;
    const out = [];
    const ll = (p) => [p[1], p[0]];
    const geom = (g, name, layer) => {
        if (!g) return;
        const t = g.type, c = g.coordinates;
        if (t === 'Point') out.push({ kind: 'point', name, layer, c: ll(c) });
        else if (t === 'MultiPoint') c.forEach(p => out.push({ kind: 'point', name, layer, c: ll(p) }));
        else if (t === 'LineString') out.push({ kind: 'line', name, layer, coords: c.map(ll) });
        else if (t === 'MultiLineString') c.forEach(l => out.push({ kind: 'line', name, layer, coords: l.map(ll) }));
        else if (t === 'Polygon') out.push({ kind: 'poly', name, layer, rings: c.map(r => openRing(r.map(ll))) });
        else if (t === 'MultiPolygon') c.forEach(pg => out.push({ kind: 'poly', name, layer, rings: pg.map(r => openRing(r.map(ll))) }));
        else if (t === 'GeometryCollection') g.geometries.forEach(x => geom(x, name, layer));
    };
    const feat = (f) => {
        const p = f.properties || {};
        geom(f.geometry, String(p.name ?? p.nome ?? p.Name ?? ''), String(p.layer ?? p.camada ?? fileName));
    };
    if (gj.type === 'FeatureCollection') (gj.features || []).forEach(feat);
    else if (gj.type === 'Feature') feat(gj);
    else geom(gj, '', fileName);
    if (!out.length) throw new Error('O GeoJSON não tem pontos, linhas ou polígonos.');
    return out;
}

/** Escolhe o leitor pelo nome do arquivo */
export function parseVector(text, fileName) {
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    if (ext === 'kml' || ext === 'kmz') return parseKml(text, fileName.replace(/\.[^.]+$/, ''));
    if (ext === 'geojson' || ext === 'json' || ext === 'gpkg') return parseGeoJson(text, fileName.replace(/\.[^.]+$/, ''));
    throw new Error('Formato não suportado: ' + ext + ' (use KML, KMZ, GeoJSON ou GPKG)');
}

/**
 * Lê um File (KML, KMZ, GeoJSON ou GPKG) e devolve o texto vetorial e as feições. No KMZ o texto devolvido
 * é o do .kml de dentro e no GPKG é o GeoJSON convertido (é ele que as definições gravam).
 */
export async function readVectorFile(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const text = ext === 'kmz' ? await kmlFromKmz(await file.arrayBuffer())
        : ext === 'gpkg' ? JSON.stringify(gpkgParaGeoJson(await file.arrayBuffer()))
        : await file.text();
    return { text, features: parseVector(text, file.name) };
}

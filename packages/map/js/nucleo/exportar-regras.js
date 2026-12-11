import { medir } from './geo/feicoes.js';
import { geometriaExportada, ROTULO_TIPO } from './camadas-regras.js';

/**
 * Exportação do EMIMap, em WGS84: uma camada em GeoJSON ou KML (com nome, observação, as colunas criadas na tabela e as medidas; numa camada de um tipo
 * só, as geometrias saem como MultiPolygon, MultiLineString ou MultiPoint) e a trilha do GPS em GPX.
 * Funções puras: devolvem o texto do arquivo. Camada: nucleo/camadas-regras.js; trilha = [{ lat, lon, alt, precisao, t, inicio? }].
 */

const arred = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

/** Atributos exportados de uma feição: nome, observação, as colunas criadas (campos da camada) e as medidas (área em ha e m², perímetro e comprimento em m) */
export function atributos(f, campos = [], medidor) {
    const p = f.properties || {}, m = medir(f.geometry, medidor);
    const a = { nome: p.nome || '', observacao: p.observacao || '' };
    campos.forEach(c => { a[c.nome] = p[c.nome] ?? ''; });
    if (m.tipo === 'poligono') Object.assign(a, { area_ha: arred(m.areaM2 / 1e4, 4), area_m2: arred(m.areaM2, 2), perimetro_m: arred(m.perimetroM, 2) });
    if (m.tipo === 'linha') a.comprimento_m = arred(m.comprimentoM, 2);
    return { tipo: m.tipo, atributos: a };
}

/** Trechos da trilha: um novo a cada ponto com `inicio` (retomada da gravação) */
export const trechosTrilha = (trilha) => trilha.reduce((acc, p, i) => { if (i === 0 || p.inicio) acc.push([]); acc[acc.length - 1].push(p); return acc; }, []);

/** GeoJSON (FeatureCollection) da camada */
export function paraGeoJson(camada, medidor) {
    const lista = camada.feicoes.map(f => ({ type: 'Feature', properties: atributos(f, camada.campos, medidor).atributos, geometry: geometriaExportada(camada.tipo, f.geometry) }));
    return JSON.stringify({ type: 'FeatureCollection', name: camada.nome, features: lista }, null, 1);
}

const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const coordsKml = (cs) => cs.map(([lon, lat]) => `${lon},${lat}`).join(' ');

function geometriaKml(g) {
    if (g.type === 'Point') return `<Point><coordinates>${coordsKml([g.coordinates])}</coordinates></Point>`;
    if (g.type === 'LineString') return `<LineString><tessellate>1</tessellate><coordinates>${coordsKml(g.coordinates)}</coordinates></LineString>`;
    if (g.type === 'Polygon') {
        const [ext, ...furos] = g.coordinates;
        return '<Polygon><outerBoundaryIs><LinearRing><coordinates>' + coordsKml(ext) + '</coordinates></LinearRing></outerBoundaryIs>'
            + furos.map(f => '<innerBoundaryIs><LinearRing><coordinates>' + coordsKml(f) + '</coordinates></LinearRing></innerBoundaryIs>').join('') + '</Polygon>';
    }
    const simples = { MultiPoint: 'Point', MultiLineString: 'LineString', MultiPolygon: 'Polygon' }[g.type];
    return '<MultiGeometry>' + g.coordinates.map(c => geometriaKml({ type: simples, coordinates: c })).join('') + '</MultiGeometry>';
}

/** KML da camada (um Folder; nome da feição = o nome dado ou o tipo e o número) */
export function paraKml(camada, medidor) {
    const cont = { poligono: 0, linha: 0, ponto: 0 };
    const marcas = camada.feicoes.map(f => {
        const { tipo, atributos: a } = atributos(f, camada.campos, medidor);
        const rotulo = a.nome || `${ROTULO_TIPO[tipo]} ${++cont[tipo]}`;
        const dados = Object.entries(a).filter(([, v]) => v !== '').map(([k, v]) => `<Data name="${k}"><value>${xml(v)}</value></Data>`).join('');
        return `<Placemark><name>${xml(rotulo)}</name>${a.observacao ? `<description>${xml(a.observacao)}</description>` : ''}<styleUrl>#estilo</styleUrl>`
            + `<ExtendedData>${dados}</ExtendedData>${geometriaKml(geometriaExportada(camada.tipo, f.geometry))}</Placemark>`;
    });
    const estilo = '<Style id="estilo"><LineStyle><color>ff00a5ff</color><width>2</width></LineStyle><PolyStyle><color>4000a5ff</color></PolyStyle></Style>';
    return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xml(camada.nome)}</name>${estilo}<Folder><name>${xml(camada.nome)}</name>\n${marcas.join('\n')}\n</Folder></Document></kml>\n`;
}

/** GPX 1.1 da trilha: um trk, um trkseg por trecho, com altitude (se houver) e hora de cada ponto */
export function paraGpx(trilha, nome = 'Trilha EMIMap') {
    const pt = (p) => `<trkpt lat="${p.lat}" lon="${p.lon}">${Number.isFinite(p.alt) ? `<ele>${arred(p.alt, 1)}</ele>` : ''}<time>${new Date(p.t).toISOString()}</time></trkpt>`;
    const segs = trechosTrilha(trilha).map(t => '<trkseg>\n' + t.map(pt).join('\n') + '\n</trkseg>');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="EMIMap" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${xml(nome)}</name>${segs.join('')}</trk></gpx>\n`;
}

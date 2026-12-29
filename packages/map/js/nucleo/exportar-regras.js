import { medir } from './geo/feicoes.js';
import { geometriaExportada } from './camadas-regras.js';

/**
 * Exportação do EMIMap, em WGS84: uma camada em GeoJSON (com nome, observação, as colunas criadas na tabela e as medidas; numa camada de um tipo
 * só, as geometrias saem como MultiPolygon, MultiLineString ou MultiPoint). O KML e o GPX estão em exportar/gravar-kml-gpx.js.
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

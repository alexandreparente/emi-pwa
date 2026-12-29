import { DEF_GEO, defEpsg } from '../raster/crs.js';
/**
 * GeoPackage (.gpkg) → GeoJSON em coordenadas geográficas. Cola entre três bibliotecas (ADR-0011 e ADR-0013): a sql.js lê
 * o banco SQLite, o formato WKB do OpenLayers lê as geometrias e o proj4 converte as coordenadas. Aqui fica o que é do
 * GeoPackage: as tabelas de metadados (gpkg_geometry_columns, gpkg_spatial_ref_sys), o cabeçalho que antecede a WKB de cada
 * geometria e a escolha da definição do sistema de coordenadas. Só leitura. Camada = nome da tabela ou da view; nome da
 * feição = coluna name/nome (se existir). As bibliotecas chegam por parâmetro (nos apps, plataforma/catalogos/geopackage.js).
 */

/** Linhas de uma consulta: { colunas, linhas: valores[][] } */
function consultar(db, sql) {
    const st = db.prepare(sql), linhas = [];
    try {
        while (st.step()) linhas.push(st.get());
        return { colunas: st.getColumnNames(), linhas };
    } finally { st.free(); }
}
/** As mesmas linhas como objetos { coluna: valor } */
function objetos(db, sql) {
    const { colunas, linhas } = consultar(db, sql);
    return linhas.map(v => Object.fromEntries(colunas.map((c, i) => [c, v[i]])));
}
/** Nome de tabela ou coluna para o SQL */
const id = (nome) => '"' + String(nome).replace(/"/g, '""') + '"';

/** Cabeçalho da geometria do GeoPackage ("GP", versão, marcas, srs_id, envelope) → { srs, wkb }; null sem geometria */
function lerCabecalho(b) {
    if (!(b instanceof Uint8Array) || b.length < 8 || b[0] !== 0x47 || b[1] !== 0x50) return null;
    const marcas = b[3];
    if (marcas & 0x10) return null;                                 // geometria vazia
    const srs = new DataView(b.buffer, b.byteOffset, b.byteLength).getInt32(4, !!(marcas & 1));
    const envelope = [0, 32, 48, 48, 64][(marcas >> 1) & 7] || 0;
    return { srs, wkb: b.subarray(8 + envelope) };
}

/** WKB → geometria GeoJSON, pelo OpenLayers; os tipos que ele não lê (curvas) recusam o arquivo, com o motivo */
function lerWkb(formatos, wkb) {
    let g;
    try { g = formatos.wkb.readGeometry(wkb); } catch (e) {
        const tipo = /geometry type (\d+)/.exec(e.message);
        throw new Error(tipo ? 'Tipo de geometria não suportado no GeoPackage (' + tipo[1] + ').' : 'O GeoPackage tem uma geometria que não pôde ser lida (' + e.message + ').');
    }
    return formatos.geojson.writeGeometryObject(g);
}

/** Aplica `conv` a cada ponto [x, y, …] de uma geometria GeoJSON */
function reprojetar(g, conv) {
    if (g.type === 'GeometryCollection') return { type: g.type, geometries: g.geometries.map(x => reprojetar(x, conv)) };
    const f = (c) => typeof c[0] === 'number' ? conv(c) : c.map(f);
    return { type: g.type, coordinates: f(g.coordinates) };
}
/** Sem sistema de coordenadas: só descarta altitude e medida (o app usa x e y) */
const soXY = ([x, y]) => [x, y];

/**
 * A definição não diz como levar o datum ao WGS 84, e ele não é um dos modernos (elipsoide GRS80 ou WGS 84, a menos de
 * poucos metros)? É o caso da WKT que o QGIS e o GDAL gravam para um datum antigo, sem TOWGS84: o proj4 converteria sem
 * deslocar, e a camada sairia dezenas de metros fora do lugar, sem aviso.
 */
function datumSemTransformacao(proj4, def) {
    const p = proj4.Proj(def), SEM_DATUM = 5;                       // PJD_NODATUM do proj4js
    const moderno = Math.abs(p.a - 6378137) < 0.01 && Math.abs(p.b - 6356752.314) < 0.01;
    return !!p.datum && p.datum.datum_type === SEM_DATUM && !moderno;
}

/**
 * Lê um GeoPackage e devolve um FeatureCollection GeoJSON (WGS84/SIRGAS, [lon, lat]), com as colunas da tabela nas propriedades.
 * @param {ArrayBuffer} buf
 * @param {{SQL:object, WKB:Function, GeoJSON:Function}} libs sql.js já iniciada e os formatos do OpenLayers
 */
export function gpkgParaGeoJson(buf, { SQL, WKB, GeoJSON }) {
    const u8 = new Uint8Array(buf);
    if (String.fromCharCode(...u8.subarray(0, 15)) !== 'SQLite format 3') throw new Error('O arquivo não é um GeoPackage (SQLite) válido.');
    const db = new SQL.Database(u8);
    try { return lerCamadas(db, { wkb: new WKB(), geojson: new GeoJSON() }); } finally { db.close(); }
}

function lerCamadas(db, formatos) {
    let mestre;
    try { mestre = new Set(consultar(db, "SELECT lower(name) FROM sqlite_master WHERE type IN ('table', 'view')").linhas.map(l => l[0])); }
    catch (e) { throw new Error('O arquivo não é um GeoPackage (SQLite) válido.'); }
    if (!mestre.has('gpkg_geometry_columns')) throw new Error('O arquivo não é um GeoPackage (sem gpkg_geometry_columns).');
    const geoCols = objetos(db, 'SELECT * FROM gpkg_geometry_columns');
    const srsLinhas = mestre.has('gpkg_spatial_ref_sys') ? objetos(db, 'SELECT * FROM gpkg_spatial_ref_sys') : [];
    const conversores = new Map();
    // todo sistema passa pelo proj4, também os geográficos (SIRGAS 2000, SAD69…): a definição conhecida pelo código
    // (nucleo/raster/crs.js) ou, sem ela, a do próprio arquivo (WKT de gpkg_spatial_ref_sys); srs 0 e -1: sem sistema.
    // O srs_id é um número do arquivo: o código EPSG é o da organização, quando ela é a EPSG
    const conversor = (srs) => {
        if (srs <= 0) return null;
        if (conversores.has(srs)) return conversores.get(srs);
        const reg = srsLinhas.find(r => r.srs_id === srs);
        const epsg = reg && /^epsg$/i.test(reg.organization || '') ? reg.organization_coordsys_id : srs;
        const def = defEpsg(epsg) || (reg && reg.definition && reg.definition !== 'undefined' ? reg.definition : null);
        if (!def) throw new Error('Sistema de coordenadas do GeoPackage não reconhecido (EPSG:' + srs + ').');
        if (!globalThis.proj4) throw new Error('Biblioteca proj4 não carregada.');
        let conv, semDatum = false;
        try { semDatum = datumSemTransformacao(globalThis.proj4, def); const pr = globalThis.proj4(def, DEF_GEO); conv = ([x, y]) => pr.forward([x, y]); } catch (e) { throw new Error('Sistema de coordenadas do GeoPackage não reconhecido (EPSG:' + srs + ').'); }
        if (semDatum) throw new Error(`O sistema de coordenadas do GeoPackage (${(reg && reg.srs_name) || 'EPSG:' + srs}) usa um datum sem transformação conhecida para o SIRGAS 2000. Converta a camada para SIRGAS 2000 e carregue de novo.`);
        conversores.set(srs, conv); return conv;
    };
    const features = [];
    for (const g of geoCols) {
        if (!mestre.has(String(g.table_name).toLowerCase())) continue;
        // a chave (fid) não é atributo; uma view não tem chave declarada: pela norma do GDAL, é a coluna OGC_FID
        const chaves = new Set(objetos(db, `PRAGMA table_info(${id(g.table_name)})`).filter(c => c.pk === 1 && /^integer$/i.test(c.type)).map(c => c.name));
        const { colunas, linhas } = consultar(db, `SELECT * FROM ${id(g.table_name)}`);
        const iGeom = colunas.indexOf(g.column_name), iNome = colunas.findIndex(c => /^(name|nome)$/i.test(c));
        for (const v of linhas) {
            const cab = lerCabecalho(v[iGeom]);
            if (!cab) continue;
            const geometry = reprojetar(lerWkb(formatos, cab.wkb), conversor(cab.srs ?? g.srs_id) || soXY);
            // as colunas da tabela (menos a geometria, a chave e os binários), o nome e a camada
            const atributos = {};
            colunas.forEach((c, i) => {
                if (i === iGeom || chaves.has(c) || /^ogc_fid$/i.test(c) || (v[i] !== null && typeof v[i] === 'object')) return;
                atributos[c] = v[i];
            });
            features.push({ type: 'Feature', properties: { ...atributos, name: iNome >= 0 && v[iNome] != null ? String(v[iNome]) : '', layer: g.table_name }, geometry });
        }
    }
    if (!features.length) throw new Error('O GeoPackage não tem feições (pontos, linhas ou polígonos).');
    return { type: 'FeatureCollection', features };
}

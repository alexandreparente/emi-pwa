import { DEF_GEO, defEpsg } from '../raster/crs.js';
/**
 * Leitor mínimo de GeoPackage (.gpkg): lê o arquivo SQLite direto (sem biblioteca) e converte as tabelas
 * de feições em GeoJSON (coordenadas geográficas). Só leitura; codificação UTF-8 (a do padrão GeoPackage).
 * Camada = nome da tabela; nome da feição = coluna name/nome (se existir).
 */

/** Leitura do formato SQLite: páginas, árvores-B de tabela, registros */
class Sqlite {
    constructor(buf) {
        this.u8 = new Uint8Array(buf);
        this.dv = new DataView(buf);
        if (String.fromCharCode(...this.u8.subarray(0, 15)) !== 'SQLite format 3') throw new Error('O arquivo não é um GeoPackage (SQLite) válido.');
        const ps = this.dv.getUint16(16); this.ps = ps === 1 ? 65536 : ps;
        this.usable = this.ps - this.u8[20];
        if (this.dv.getUint32(56) > 1) throw new Error('GeoPackage com texto em UTF-16 não é suportado.');
        this.dec = new TextDecoder();
    }
    varint(p) {
        let v = 0n, i = 0;
        for (; i < 8; i++) { const b = this.u8[p + i]; v = (v << 7n) | BigInt(b & 0x7f); if (!(b & 0x80)) return [Number(v), i + 1]; }
        v = (v << 8n) | BigInt(this.u8[p + 8]);
        return [Number(BigInt.asIntN(64, v)), 9];
    }
    /** Percorre a tabela cuja raiz é a página `pg` (1-based) chamando cb(rowid, valores) */
    percorrer(pg, cb) {
        const base = (pg - 1) * this.ps, h = pg === 1 ? 100 : 0, o = base + h, t = this.u8[o];
        const n = this.dv.getUint16(o + 3);
        if (t === 0x05) {
            const ptrs = o + 12;
            for (let i = 0; i < n; i++) this.percorrer(this.dv.getUint32(base + this.dv.getUint16(ptrs + 2 * i)), cb);
            this.percorrer(this.dv.getUint32(o + 8), cb);
        } else if (t === 0x0d) {
            for (let i = 0; i < n; i++) {
                let p = base + this.dv.getUint16(o + 8 + 2 * i);
                const [tam, a] = this.varint(p); p += a;
                const [rowid, b] = this.varint(p); p += b;
                cb(rowid, this.registro(p, tam));
            }
        }
    }
    /** Carga útil (com páginas de estouro, se houver) e decodificação do registro */
    registro(p, tam) {
        const U = this.usable, X = U - 35;
        let dados;
        if (tam <= X) dados = this.u8.subarray(p, p + tam);
        else {
            const M = Math.floor((U - 12) * 32 / 255) - 23;
            const K = M + ((tam - M) % (U - 4));
            const local = K <= X ? K : M;
            dados = new Uint8Array(tam);
            dados.set(this.u8.subarray(p, p + local), 0);
            let got = local, next = this.dv.getUint32(p + local);
            while (got < tam && next) {
                const q = (next - 1) * this.ps, nx = this.dv.getUint32(q), c = Math.min(U - 4, tam - got);
                dados.set(this.u8.subarray(q + 4, q + 4 + c), got); got += c; next = nx;
            }
        }
        const dv = new DataView(dados.buffer, dados.byteOffset, dados.byteLength);
        const rd = (pos) => { let v = 0n, i = 0; for (; i < 8; i++) { const b = dados[pos + i]; v = (v << 7n) | BigInt(b & 0x7f); if (!(b & 0x80)) return [Number(v), i + 1]; } return [0, 9]; };
        const [hs, hl] = rd(0);
        const tipos = []; let q = hl;
        while (q < hs) { const [s, l] = rd(q); tipos.push(s); q += l; }
        let pos = hs; const vals = [];
        for (const s of tipos) {
            let v = null;
            if (s === 1) { v = dv.getInt8(pos); pos += 1; }
            else if (s === 2) { v = dv.getInt16(pos); pos += 2; }
            else if (s === 3) { v = (dv.getInt8(pos) << 16) | dv.getUint16(pos + 1); pos += 3; }
            else if (s === 4) { v = dv.getInt32(pos); pos += 4; }
            else if (s === 5) { v = dv.getInt16(pos) * 4294967296 + dv.getUint32(pos + 2); pos += 6; }
            else if (s === 6) { v = Number(dv.getBigInt64(pos)); pos += 8; }
            else if (s === 7) { v = dv.getFloat64(pos); pos += 8; }
            else if (s === 8) v = 0;
            else if (s === 9) v = 1;
            else if (s >= 12 && s % 2 === 0) { const l = (s - 12) / 2; v = dados.subarray(pos, pos + l); pos += l; }
            else if (s >= 13) { const l = (s - 13) / 2; v = this.dec.decode(dados.subarray(pos, pos + l)); pos += l; }
            vals.push(v);
        }
        return vals;
    }
    /** Linhas de uma tabela como objetos {coluna: valor}; a coluna INTEGER PRIMARY KEY recebe o rowid */
    linhas(raiz, colunas, aliasRowid) {
        const out = [];
        this.percorrer(raiz, (rowid, v) => {
            const o = {};
            colunas.forEach((c, i) => { o[c] = c === aliasRowid ? rowid : (v[i] === undefined ? null : v[i]); });
            out.push(o);
        });
        return out;
    }
}

/** Colunas (e a coluna alias do rowid) a partir do CREATE TABLE */
function colunasDoSql(sql) {
    const ini = sql.indexOf('('), fim = sql.lastIndexOf(')');
    const corpo = sql.slice(ini + 1, fim), partes = []; let nivel = 0, cur = '';
    for (const ch of corpo) {
        if (ch === '(') nivel++; else if (ch === ')') nivel--;
        if (ch === ',' && nivel === 0) { partes.push(cur); cur = ''; } else cur += ch;
    }
    partes.push(cur);
    const cols = []; let alias = null;
    for (const p of partes) {
        const t = p.trim();
        if (/^(constraint|primary\s+key|unique|foreign\s+key|check)\b/i.test(t)) continue;
        const m = t.match(/^(?:"([^"]+)"|`([^`]+)`|\[([^\]]+)\]|(\S+))\s*(.*)$/s);
        if (!m) continue;
        const nome = m[1] || m[2] || m[3] || m[4];
        cols.push(nome);
        if (/^integer\b/i.test(m[5]) && /primary\s+key/i.test(m[5])) alias = nome;
    }
    return { cols, alias };
}

/** Geometria do GeoPackage (cabeçalho GP + WKB) → { geom: GeoJSON em [x, y], srs } */
function lerGeometria(b) {
    if (!(b instanceof Uint8Array) || b.length < 8 || b[0] !== 0x47 || b[1] !== 0x50) return null;
    const flags = b[3];
    if (flags & 0x10) return null;                                  // geometria vazia
    const le = !!(flags & 1), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const srs = dv.getInt32(4, le);
    const env = [0, 32, 48, 48, 64][(flags >> 1) & 7] || 0;
    let p = 8 + env;
    const wkb = () => {
        const l = b[p] === 1; p += 1;
        let t = dv.getUint32(p, l); p += 4;
        let z = false, m = false;
        if (t & 0x80000000) z = true; if (t & 0x40000000) m = true;
        if (t & 0x20000000) p += 4;                                 // EWKB com SRID embutido
        t &= 0xffff;
        if (t >= 1000) { const k = Math.floor(t / 1000); z = k === 1 || k === 3; m = k === 2 || k === 3; t %= 1000; }
        const pt = () => { const x = dv.getFloat64(p, l), y = dv.getFloat64(p + 8, l); p += 16 + (z ? 8 : 0) + (m ? 8 : 0); return [x, y]; };
        const n = () => { const v = dv.getUint32(p, l); p += 4; return v; };
        const arr = (f) => { const c = n(), r = []; for (let i = 0; i < c; i++) r.push(f()); return r; };
        if (t === 1) return { type: 'Point', coordinates: pt() };
        if (t === 2) return { type: 'LineString', coordinates: arr(pt) };
        if (t === 3) return { type: 'Polygon', coordinates: arr(() => arr(pt)) };
        if (t === 4) return { type: 'MultiPoint', coordinates: arr(() => wkb().coordinates) };
        if (t === 5) return { type: 'MultiLineString', coordinates: arr(() => wkb().coordinates) };
        if (t === 6) return { type: 'MultiPolygon', coordinates: arr(() => wkb().coordinates) };
        if (t === 7) return { type: 'GeometryCollection', geometries: arr(wkb) };
        throw new Error('Tipo de geometria não suportado no GeoPackage (' + t + ').');
    };
    return { geom: wkb(), srs };
}

function reprojetar(g, conv) {
    const pt = (c) => conv(c);
    if (g.type === 'GeometryCollection') return { type: g.type, geometries: g.geometries.map(x => reprojetar(x, conv)) };
    const f = (c, nivel) => nivel === 0 ? pt(c) : c.map(x => f(x, nivel - 1));
    const nivel = { Point: 0, LineString: 1, MultiPoint: 1, Polygon: 2, MultiLineString: 2, MultiPolygon: 3 }[g.type];
    return { type: g.type, coordinates: f(g.coordinates, nivel) };
}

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

/** Lê um GeoPackage (ArrayBuffer) e devolve um FeatureCollection GeoJSON (WGS84/SIRGAS, [lon, lat]), com as colunas da tabela nas propriedades */
export function gpkgParaGeoJson(buf) {
    const db = new Sqlite(buf);
    const mestre = db.linhas(1, ['type', 'name', 'tbl_name', 'rootpage', 'sql']);
    const tab = (nome) => mestre.find(r => r.type === 'table' && r.name.toLowerCase() === nome);
    const gc = tab('gpkg_geometry_columns');
    if (!gc) throw new Error('O arquivo não é um GeoPackage (sem gpkg_geometry_columns).');
    const geoCols = db.linhas(gc.rootpage, colunasDoSql(gc.sql).cols, colunasDoSql(gc.sql).alias);
    const srsT = tab('gpkg_spatial_ref_sys');
    let srsLinhas = [];
    if (srsT) { const c = colunasDoSql(srsT.sql); srsLinhas = db.linhas(srsT.rootpage, c.cols, c.alias); }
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
        try { semDatum = datumSemTransformacao(globalThis.proj4, def); const pr = globalThis.proj4(def, DEF_GEO); conv = (c) => pr.forward(c); } catch (e) { throw new Error('Sistema de coordenadas do GeoPackage não reconhecido (EPSG:' + srs + ').'); }
        if (semDatum) throw new Error(`O sistema de coordenadas do GeoPackage (${(reg && reg.srs_name) || 'EPSG:' + srs}) usa um datum sem transformação conhecida para o SIRGAS 2000. Converta a camada para SIRGAS 2000 e carregue de novo.`);
        conversores.set(srs, conv); return conv;
    };
    const features = [];
    for (const g of geoCols) {
        const t = tab(String(g.table_name).toLowerCase());
        if (!t) continue;
        const { cols, alias } = colunasDoSql(t.sql);
        const nomeCol = cols.find(c => /^(name|nome)$/i.test(c));
        for (const r of db.linhas(t.rootpage, cols, alias)) {
            const gg = lerGeometria(r[g.column_name]);
            if (!gg) continue;
            const conv = conversor(gg.srs ?? g.srs_id);
            const geometry = conv ? reprojetar(gg.geom, conv) : gg.geom;
            // as colunas da tabela (menos a geometria, a chave fid e os binários), o nome e a camada
            const atributos = {};
            cols.forEach(c => {
                const v = r[c];
                if (c === g.column_name || c === alias || (v !== null && typeof v === 'object')) return;
                atributos[c] = typeof v === 'bigint' ? Number(v) : v;
            });
            features.push({ type: 'Feature', properties: { ...atributos, name: nomeCol && r[nomeCol] != null ? String(r[nomeCol]) : '', layer: g.table_name }, geometry });
        }
    }
    if (!features.length) throw new Error('O GeoPackage não tem feições (pontos, linhas ou polígonos).');
    return { type: 'FeatureCollection', features };
}

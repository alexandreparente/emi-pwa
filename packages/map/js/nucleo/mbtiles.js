import { Sqlite, colunasDoSql } from '#nucleo/vector/gpkg.js';

/**
 * Leitor de MBTiles de imagem (PNG, JPG ou WEBP): o arquivo SQLite (lido pelo leitor do GeoPackage, sem biblioteca) com a
 * tabela tiles (zoom_level, tile_column, tile_row, tile_data) ou, como a GDAL grava, as tabelas map e images (a "tiles" é
 * uma vista, que o leitor não executa). Linhas no esquema TMS (tile_row de baixo para cima); aqui, XYZ, o do Leaflet.
 * Os metadados (tabela metadata): format, bounds (oeste, sul, leste, norte, em graus), minzoom, maxzoom, name; o que faltar
 * sai dos próprios ladrilhos. MBTiles vetorial (format pbf) é recusado. Puro (sem DOM).
 *
 *   lerMbtiles(ArrayBuffer) → { nome, formato, tipo (mime), minzoom, maxzoom, limites: [oeste, sul, leste, norte],
 *                               ladrilho(z, x, y) → Uint8Array | null, total }
 */
const TIPOS = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

/** Formato pelos primeiros bytes do ladrilho */
function formatoDosBytes(b) {
    if (!b || b.length < 4) return null;
    if (b[0] === 0x89 && b[1] === 0x50) return 'png';
    if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
    if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57) return 'webp';
    if (b[0] === 0x1f && b[1] === 0x8b) return 'pbf';   // gzip: ladrilho vetorial
    return null;
}

/** Longitude e latitude do canto noroeste do ladrilho XYZ (z, x, y) */
const lon = (x, z) => x / 2 ** z * 360 - 180;
const lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return 180 / Math.PI * Math.atan(Math.sinh(n)); };

export function lerMbtiles(buf) {
    let db;
    try { db = new Sqlite(buf); } catch { throw new Error('O arquivo não é um MBTiles (SQLite) válido.'); }
    const mestre = db.linhas(1, ['type', 'name', 'tbl_name', 'rootpage', 'sql']);
    const tab = (nome) => mestre.find(r => r.type === 'table' && String(r.name).toLowerCase() === nome);
    const linhas = (t) => { const c = colunasDoSql(t.sql); return db.linhas(t.rootpage, c.cols, c.alias); };

    const meta = {};
    const tm = tab('metadata');
    if (tm) linhas(tm).forEach(r => { if (r.name != null) meta[String(r.name).toLowerCase()] = r.value; });

    // ladrilhos: chave "z/x/y" (XYZ) → bytes
    const mapa = new Map();
    const pôr = (z, x, yTms, dados) => {
        if (!(dados instanceof Uint8Array) || !Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(yTms)) return;
        mapa.set(`${z}/${x}/${2 ** z - 1 - yTms}`, dados);
    };
    const tt = tab('tiles');
    if (tt) linhas(tt).forEach(r => pôr(r.zoom_level, r.tile_column, r.tile_row, r.tile_data));
    else if (tab('map') && tab('images')) {
        const imagens = new Map(linhas(tab('images')).map(r => [String(r.tile_id), r.tile_data]));
        linhas(tab('map')).forEach(r => pôr(r.zoom_level, r.tile_column, r.tile_row, imagens.get(String(r.tile_id))));
    } else throw new Error('O arquivo não é um MBTiles (sem a tabela tiles).');
    if (!mapa.size) throw new Error('O MBTiles não tem ladrilhos.');

    const primeiro = mapa.values().next().value;
    const formato = String(meta.format || formatoDosBytes(primeiro) || '').toLowerCase();
    if (formato === 'pbf' || formatoDosBytes(primeiro) === 'pbf') throw new Error('MBTiles vetorial não é suportado; use um MBTiles de imagem (PNG, JPG ou WEBP).');
    if (!TIPOS[formato]) throw new Error(`Formato de ladrilho do MBTiles não suportado (${formato || 'desconhecido'}).`);

    const zooms = [...mapa.keys()].map(k => Number(k.split('/')[0]));
    const zMin = Math.min(...zooms), zMax = Math.max(...zooms);
    const inteiro = (v, padrao) => (Number.isFinite(Number(v)) && String(v).trim() !== '' ? Math.round(Number(v)) : padrao);
    const minzoom = inteiro(meta.minzoom, zMin), maxzoom = inteiro(meta.maxzoom, zMax);

    let limites = String(meta.bounds || '').split(',').map(Number);
    if (limites.length !== 4 || limites.some(v => !Number.isFinite(v)) || !(limites[2] > limites[0] && limites[3] > limites[1])) {
        // sem bounds: a caixa dos ladrilhos do maior zoom
        const ks = [...mapa.keys()].map(k => k.split('/').map(Number)).filter(([z]) => z === zMax);
        const xs = ks.map(k => k[1]), ys = ks.map(k => k[2]);
        limites = [lon(Math.min(...xs), zMax), lat(Math.max(...ys) + 1, zMax), lon(Math.max(...xs) + 1, zMax), lat(Math.min(...ys), zMax)];
    }

    return {
        nome: meta.name ? String(meta.name) : '', formato, tipo: TIPOS[formato], minzoom, maxzoom, limites, total: mapa.size,
        ladrilho: (z, x, y) => mapa.get(`${z}/${x}/${y}`) || null,
    };
}

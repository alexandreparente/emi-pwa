/**
 * Bibliotecas de leitura de GeoPackage, que vêm com o app: sql.js (nucleo/vendor/sqljs, script clássico que define
 * `initSqlJs`) para o banco SQLite e os formatos WKB e GeoJSON do OpenLayers (nucleo/vendor/ol-wkb, módulo ES) para as
 * geometrias. Carregadas na primeira vez que um .gpkg é aberto (sem internet, só se um já foi aberto antes com internet).
 *   carregarGeopackage() → promessa com { SQL, WKB, GeoJSON }, o que nucleo/vector/gpkg.js recebe
 */
const VENDOR = new URL('../../nucleo/vendor/', import.meta.url).href;
let promessa = null;

const carregarScript = (src) => new Promise((ok, erro) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = () => { s.remove(); erro(new Error('arquivo não encontrado')); };
    document.head.appendChild(s);
});

export function carregarGeopackage() {
    promessa = promessa || Promise.all([
        carregarScript(VENDOR + 'sqljs/sql-asm-memory-growth.js').then(() => globalThis.initSqlJs()),
        import(VENDOR + 'ol-wkb/ol-wkb.min.js'),
    ]).then(([SQL, { WKB, GeoJSON }]) => ({ SQL, WKB, GeoJSON }))
        .catch(() => { promessa = null; throw new Error('não foi possível carregar a biblioteca de GeoPackage. Abra um GeoPackage uma vez com internet para usar sem ela.'); });
    return promessa;
}

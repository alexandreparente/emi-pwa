# sql.js 1.17.0

SQLite compilado para JavaScript: https://github.com/sql-js/sql.js (licença MIT em `LICENSE`, autores em `AUTHORS`; o SQLite
é de domínio público).

`sql-asm-memory-growth.js` é o arquivo `dist/sql-asm-memory-growth.js` do pacote npm `sql.js@1.17.0`, sem alterações: script
clássico que define `initSqlJs`. É a versão em JavaScript puro, com memória que cresce conforme o arquivo; a versão em
WebAssembly é menor, mas exigiria afrouxar a política de segurança dos apps (`wasm-unsafe-eval` na CSP). Os autores marcaram a
versão em JavaScript puro como obsoleta (há um aviso no console, https://github.com/sql-js/sql.js/issues/635): numa atualização, ver
se ela ainda existe (ADR-0013).

Uso: a leitura do banco SQLite dos arquivos GeoPackage (`nucleo/vector/gpkg.js`), carregada na primeira vez por
`plataforma/catalogos/geopackage.js` (ADR-0013).

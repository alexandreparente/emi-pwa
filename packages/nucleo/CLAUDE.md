# nucleo (compartilhado)

- Regras e cálculos puros: sem DOM, `fetch`, `localStorage`, `indexedDB` nem estado de tela (o `DOMParser` é permitido). Spec 100.
- Não importa de nenhum outro pacote (`testes/estaticos/pacotes.mjs`); dentro dele, import relativo.
- Geoprocessamento pela biblioteca consagrada de `vendor/` (proj4, JSTS, geotiff, pdf-lib), não por conta própria (ADR-0011). Desvio conhecido: `vector/gpkg.js` lê o SQLite sem biblioteca; não copiar.
- O que precisa do app chega por `util/portas.js`, nunca por import de arquivo do app.
- Mudança aqui afeta os 3 apps: `npm test`.

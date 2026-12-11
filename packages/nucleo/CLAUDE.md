# nucleo (compartilhado)

- Regras e cálculos puros: sem DOM, `fetch`, `localStorage`, `indexedDB` nem estado de tela (o `DOMParser` é permitido). Spec 100.
- Não importa de nenhum outro pacote (`testes/estaticos/pacotes.mjs`); dentro dele, import relativo.
- Cálculo cartográfico pela biblioteca de `vendor/` (proj4, JSTS, geotiff, pdf-lib), não por conta própria (ARQUITETURA, seção 3, regra 8).
- O que precisa do app chega por `util/portas.js`, nunca por import de arquivo do app.
- Mudança aqui afeta os 3 apps: `npm test`.

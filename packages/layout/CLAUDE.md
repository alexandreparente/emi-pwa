# EMILayout (packages/layout)

- Cartas-imagem em PDF e GeoPDF: modelos de layout, camadas vetoriais, imagens STAC, legendas, norte, escala, dados e fontes. Especificação: `docs/ESPECIFICACAO.md`.
- Testes: `npm run test:layout`; spec isolado em `dist/emilayout/tests`: `node run.js --navegador <filtro>`.
- Estado: `js/nucleo/aplicativo-estado.js` (`state`, `bus`); gancho de teste `window.__emilayout`. Portas registradas no `main.js`.
- Exclusivo do app: `editores/modelos/` (editor de modelos), `editores/imagens/` (Imagens encontradas), `js/nucleo/geopdf/`, `itens/` de modelos, escalas, nortes, stac, rampas, legendas, dados e fontes.
- Variável de tema nova: `campos-tema.js` → `report.css` → `npm run modelo-tema:layout`. Modelos editados à mão: `npm run ordenar`.

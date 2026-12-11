# EMIPhoto (packages/photo)

- Relatório fotográfico em PDF a partir de fotos com EXIF e GPS, com mapa de localização.
- Testes: `npm run test:photo`; spec isolado em `dist/emiphoto/tests`: `node run.js --navegador <filtro>`.
- Estado: `js/nucleo/aplicativo-estado.js`; portas registradas no `main.js`.
- Desvio conhecido (spec 100, `DESVIOS`): `report/` importa a seção `mapas/`, e o desenho do mapa lê a tela direto. Não copiar.
- Variável de tema nova: `campos-tema.js` → `report.css` → `npm run modelo-tema:photo`.

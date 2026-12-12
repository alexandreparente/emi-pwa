# EMIMap (packages/map)

- Mapa de campo: GPS e trilha, camadas vetoriais (KML, KMZ, GeoJSON, GPKG), de consulta (FlatGeobuf, só a área visível) e de imagem (GeoPDF, GeoTIFF), edição, medições, tabela de atributos, rota sem internet.
- Testes: `npm run test:map`; spec isolado em `dist/emimap/tests`: `node run.js --navegador <filtro>`.
- Bibliotecas só dele em `vendor/` (Leaflet, Terra Draw, pdfjs, GeographicLib, roadgraph-router, pmtiles, flatgeobuf); desenho e edição pelo Terra Draw, cálculo pelo JSTS e pela GeographicLib.
- Não registra portas (não usa temas nem itens do usuário compartilhados). Avisos pelo `notify(texto, tipo)` do `main.js`; tipo `'dica'` só com a preferência Habilitar dicas.
- O worker de rotas não vê o import map: importa por caminho relativo.

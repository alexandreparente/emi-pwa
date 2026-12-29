# OpenLayers 10.11.0: mapa, camadas e edição

Mapa, camadas de ladrilhos e vetoriais, GeoJSON, desenho, edição, seleção, aderência, reprojeção de imagens e gravação de GPX do
OpenLayers (https://openlayers.org/, licença BSD-2-Clause em `LICENSE.md`), num módulo ES. Entram junto a rbush 4 (MIT,
`LICENSE-rbush`) e a quickselect 3 (ISC, `LICENSE-quickselect`), das quais o OpenLayers depende.

- `ol.min.js`: gerado de `entrada.txt`, a lista do que é exportado;
- `ol.css`: `ol.css` do pacote npm, sem alterações.

O pacote npm `ol` é dividido em centenas de módulos; `ol.min.js` junta os necessários em um arquivo. Isso é feito uma vez, ao
atualizar a versão ou ao precisar de mais uma classe, e não é etapa de build do projeto (ADR-0001). Para refazer, numa pasta fora do
repositório, com o `entrada.txt` desta pasta copiado como `entrada.js`:

    npm install ol@10.11.0 esbuild@0.28.2
    npx esbuild entrada.js --bundle --format=esm --minify --legal-comments=inline --outfile=ol.min.js

Uso: o mapa do EMIMap (`js/mapa/`), as imagens (`js/camadas/imagem.js`), a posição do GPS (`js/gps/posicao.js`) e a edição
(`js/edicao/desenho-ol.js`).

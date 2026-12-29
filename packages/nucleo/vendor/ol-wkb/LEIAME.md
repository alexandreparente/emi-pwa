# OpenLayers 10.11.0: leitor de WKB

Só os formatos `ol/format/WKB` e `ol/format/GeoJSON` do OpenLayers (https://openlayers.org/, licença BSD-2-Clause em
`LICENSE.md`), num módulo ES que exporta `WKB` e `GeoJSON`. Não entra nenhuma outra biblioteca no arquivo.

O pacote npm `ol` é dividido em centenas de módulos; `ol-wkb.min.js` junta os necessários em um arquivo. Isso é feito uma
vez, ao atualizar a versão, e não é etapa de build do projeto (ADR-0001). Para refazer, numa pasta fora do repositório:

    npm install ol@10.11.0 esbuild@0.28.2
    echo "export { default as WKB } from 'ol/format/WKB.js'; export { default as GeoJSON } from 'ol/format/GeoJSON.js';" > entrada.js
    npx esbuild entrada.js --bundle --format=esm --minify --legal-comments=inline --outfile=ol-wkb.min.js

Uso: as geometrias dos arquivos GeoPackage (`nucleo/vector/gpkg.js`), carregado na primeira vez por
`plataforma/catalogos/geopackage.js` (ADR-0013).

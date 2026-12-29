# OpenLayers 10.11.0: leitura e gravação de KML

Só o formato `ol/format/KML` do OpenLayers (https://openlayers.org/, licença BSD-2-Clause em `LICENSE.md`), com o que ele importa
do próprio OpenLayers, num módulo ES que exporta `KML`. Não entra nenhuma outra biblioteca no arquivo.

O pacote npm `ol` é dividido em centenas de módulos; `ol-kml.min.js` junta os necessários em um arquivo. Isso é feito uma
vez, ao atualizar a versão, e não é etapa de build do projeto (ADR-0001). Para refazer, numa pasta fora do repositório:

    npm install ol@10.11.0 esbuild@0.28.2
    echo "export { default as KML } from 'ol/format/KML.js';" > entrada.js
    npx esbuild entrada.js --bundle --format=esm --minify --legal-comments=inline --outfile=ol-kml.min.js

Uso: a leitura dos arquivos KML e KMZ nos três apps (`nucleo/vector/readers.js`) e a gravação de KML no EMIMap
(`js/exportar/gravar-kml-gpx.js`).

# OpenLayers 10.11.0: Web Mercator e grade de blocos

Só as conversões entre longitude e latitude e o Web Mercator (`ol/proj`) e a grade de blocos XYZ (`ol/tilegrid`) do OpenLayers
(https://openlayers.org/, licença BSD-2-Clause em `LICENSE.md`), com o que importam do próprio OpenLayers, num módulo ES. Não
entra nenhuma outra biblioteca no arquivo.

O pacote npm `ol` é dividido em centenas de módulos; `ol-ladrilhos.min.js` junta os necessários em um arquivo. Isso é feito uma
vez, ao atualizar a versão, e não é etapa de build do projeto (ADR-0001). Para refazer, numa pasta fora do repositório, com um
`entrada.js` destas duas linhas:

    export { fromLonLat, getPointResolution, toLonLat } from 'ol/proj.js';
    export { createXYZ } from 'ol/tilegrid.js';

    npm install ol@10.11.0 esbuild@0.28.2
    npx esbuild entrada.js --bundle --format=esm --minify --legal-comments=inline --outfile=ol-ladrilhos.min.js

Uso: o mapa base impresso do EMILayout (`js/nucleo/raster/xyz.js`) e os mapas do relatório do EMIPhoto (`js/nucleo/geo/geo.js`).

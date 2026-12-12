# PMTiles (leitura de arquivos PMTiles), versão 4.5.0

Pacote npm `pmtiles` 4.5.0, do projeto Protomaps (https://github.com/protomaps/PMTiles, licença BSD-3-Clause em
`LICENSE`). Arquivo copiado sem mudanças: `dist/pmtiles.js` → `pmtiles.js` (script clássico que define `window.pmtiles`;
descomprime pelo `DecompressionStream` do navegador, sem a dependência fflate da versão em módulo ES).

No EMIMap: mapa base a partir de um arquivo PMTiles de imagem guardado no aparelho (Configurações > Mapa base), carregada
na primeira vez que for preciso por `js/catalogos/pmtiles.js`; a cola com o app está em `js/nucleo/pmtiles-abrir.js`.

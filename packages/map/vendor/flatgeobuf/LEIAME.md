# FlatGeobuf (leitura de arquivos FlatGeobuf), versão 4.7.0

Pacote npm `flatgeobuf` 4.7.0 (https://github.com/flatgeobuf/flatgeobuf, licença BSD-3-Clause em `LICENSE`). Arquivo
copiado sem mudanças: `dist/flatgeobuf-geojson.min.js` (script clássico que define `window.flatgeobuf`, com
`deserialize` para GeoJSON). Ele traz dentro as dependências: flatbuffers 25.9.23 (Apache-2.0, `LICENSE-flatbuffers`),
slice-source 0.4.1 (BSD-3-Clause, `LICENSE-slice-source`), @repeaterjs/repeater 3.1.0 (MIT, `LICENSE-repeater`) e a cola
JavaScript de @bokuweb/zstd-wasm 0.0.27 (MIT, https://github.com/bokuweb/zstd-wasm). O `zstd.wasm` do pacote não foi
copiado: só serve para FlatGeobuf comprimido em zstd, que o EMIMap não lê.

No EMIMap: camada de consulta a partir de um arquivo FlatGeobuf guardado no aparelho (Carregar camadas), carregada na
primeira vez que for preciso por `js/catalogos/flatgeobuf.js`; a cola com o app está em `js/nucleo/flatgeobuf-ler.js`.

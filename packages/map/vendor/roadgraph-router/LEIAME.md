# roadgraph-router-v2 0.5.1

Motor de rotas sobre dados do OpenStreetMap (A\*, mãos únicas, restrições de conversão e de acesso):
https://github.com/danieljvsa/roadgraph-router (pacote npm `roadgraph-router-v2`). Licença MIT, em `LICENSE` (do mesmo
repositório).

Os `.js` são a compilação de `src/index.ts` (e do que ele importa) do commit `7ad37f2`, um módulo ES2022 por arquivo, sem
bundler, com `.js` acrescentado aos imports relativos. O código não foi alterado. Para atualizar:
`node scripts/atualizar-roadgraph.mjs <pasta do roadgraph-router>` (na raiz do repositório).

Uso: as rotas sem internet do EMIMap (`js/pesquisa/`). O motor roda num Web Worker (`js/pesquisa/trabalhador.js`) e lê a rede de
ruas (`.efrb`) guardada no navegador, aos pedaços, sem rede.

A rede `.efrb` não vem com o aplicativo: é gerada a partir de um recorte `.osm.pbf` do OpenStreetMap (dados © colaboradores
do OpenStreetMap, licença ODbL) com o compilador do próprio pacote (Node 22.5 ou mais novo):

```sh
npx -p roadgraph-router-v2 roadgraph-compile recorte.osm.pbf --output veiculos.efrb --profile car,motorcycle,truck --compression gzip
npx -p roadgraph-router-v2 roadgraph-compile recorte.osm.pbf --output a-pe.efrb --profile pedestrian,bicycle --compression gzip
```

Carro, moto e caminhão cabem numa rede; a pé e de bicicleta precisam de outra (usam calçadas, trilhas e ciclovias, que a
rede de veículos deixa de fora). O EMIMap aceita as duas ao mesmo tempo (Configurações > Rotas).

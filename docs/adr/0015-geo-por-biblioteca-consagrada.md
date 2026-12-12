# ADR-0015. Operações técnicas de geoprocessamento por biblioteca consagrada

*Aceita em 12/12/2026, por decisão da responsável. Reforça a regra 8 da seção 3 de `docs/ARQUITETURA.md` e o ADR-0001
(dependência nova só com necessidade: esta é uma necessidade).*

## Contexto

A regra 8 já pedia biblioteca consolidada para cálculo cartográfico, mas admitia implementação própria "em caso
excepcional", e isso abriu espaço para leitores de formato escritos à mão. O caso que motivou a decisão: o suporte a
PMTiles como mapa base foi feito primeiro com um leitor próprio da especificação, quando a biblioteca de referência do
formato (pmtiles.js, do Protomaps) existe, é pequena e é mantida pelos autores do formato. Código próprio de geo repete
trabalho já feito, exige manutenção a cada versão do formato ou do cálculo e tende a falhar nos casos que a biblioteca
já trata (variantes do formato, bordas numéricas, arquivos de outros programas), sem que os testes do app os conheçam.

## Decisão

- Toda operação técnica de geoprocessamento usa uma biblioteca consagrada, posta em `vendor/` com a licença:
  - cálculo geométrico e cartográfico (área, distância, buffer, união, recorte, simplificação, validação);
  - sistemas de coordenadas e projeções;
  - leitura e escrita de formatos geográficos (vetoriais, raster, ladrilhos, georreferência de PDF e de imagem);
  - desenho e edição de geometrias, mapa e ladrilhos.
- Consagrada é a biblioteca de referência do formato ou do cálculo, ou outra de uso amplo, mantida e com testes
  próprios (ex.: JSTS, proj4, GeographicLib, Leaflet, Terra Draw, geotiff.js, PDF.js, pdf-lib, pmtiles.js).
- O código do app só faz a cola: chamar a biblioteca, converter entre os formatos dela e os do app, traduzir mensagens e
  ligar o resultado à tela. A cola não conta como implementação própria.
- Implementação própria só quando não existe biblioteca consagrada que faça a operação (ou ela não roda no navegador sem
  build), com aprovação da responsável e a justificativa no comentário de cabeçalho do arquivo e numa entrada de
  `DESVIOS` (docs/ARQUITETURA.md). Tamanho da biblioteca não é, sozinho, motivo para escrever a própria: pese-o pelo
  carregamento sob demanda (carregar na primeira vez que for preciso).
- Ao escolher entre duas bibliotecas, prefira a de referência do formato e a que não exige build nem dependências extras.

## Consequências

- O leitor próprio de PMTiles (`packages/map/js/nucleo/pmtiles.js`) é trocado pela pmtiles.js em `vendor/pmtiles`; o arquivo vira a cola com ela (`nucleo/pmtiles-abrir.js`).
- Implementações próprias que já existem ficam como desvios conhecidos, a rever quando forem mexidas: o leitor SQLite do
  GeoPackage (`packages/nucleo/vector/gpkg.js`). Uma revisão completa do código à procura de outras está fora desta
  decisão.
- Cada biblioteca nova entra em `vendor/` (spec 103: pasta própria e licença), carregada sob demanda quando não é usada
  na abertura do app (medida de carregamento, ADR-0010, quando mexer no carregamento inicial).

## Condição de revisão

Rever se uma biblioteca consagrada deixar de ser mantida, se não houver nenhuma para um formato necessário, ou se o peso
de uma delas atrasar a abertura do app de forma medida.

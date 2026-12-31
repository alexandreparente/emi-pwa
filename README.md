# EMILayout, EMIPhoto e EMIMap

Este repositório reúne ferramentas desenvolvidas para auxiliar a elaboração de documentos técnicos e o trabalho de campo. São três aplicativos que funcionam diretamente no navegador, sem necessidade de instalar programas ou manter um servidor próprio: dois geram documentos em PDF e o terceiro é um mapa de campo com GPS e edição de polígonos.

## Os aplicativos

### EMILayout

Aplicativo para criação de layouts cartográficos, com recursos para composição, edição e exportação de cartas-imagem.

**Acesse:** https://alexandreparente.github.io/emi-pwa/emilayout/app.html

![EMILayout: carta-imagem em cor natural e NDVI, com localização, dados e legenda](site/capturas/emilayout.webp)

- Importa feições nos formatos KML, KMZ, GeoJSON e GPKG, com validação de geometrias, incluindo identificação de contornos que se cruzam e coordenadas fora dos limites.
- Permite montar layouts a partir de modelos, com mapa principal e mapas secundários, que podem ser movidos na folha sem mudar a escala, grade UTM, escalas gráfica e numérica, seta de norte, legenda, tabela de vértices e área, localização (município e UF, com base na malha do IBGE), notas, responsáveis e logotipo.
- Mede área, comprimento e centroide pelo método e nas unidades escolhidos em Configurações (Cálculos e Unidades), com o mesmo cálculo do EMIMap.
- Disponibiliza mapas-base XYZ (OpenStreetMap e outros) e imagens de satélite por meio de serviços STAC, como INPE Brazil Data Cube, AWS Earth Search e Microsoft Planetary Computer. Permite trabalhar com composições de bandas e índices espectrais, como NDVI.
- Exporta documentos em PDF pela impressão do navegador e permite converter o resultado em **GeoPDF**, com georreferenciamento incorporado ao próprio arquivo. O documento pode ser aberto no QGIS e em outros programas de SIG, sem necessidade de arquivos auxiliares.
- Oferece temas visuais editáveis e permite cadastrar itens próprios, como logotipos, cargos, timbres e mapas-base. As definições podem ser salvas e carregadas para continuar o trabalho posteriormente ou em outro computador.

### EMIPhoto

Aplicativo para elaboração de relatórios fotográficos com informações de localização e metadados das imagens.

**Acesse:** https://alexandreparente.github.io/emi-pwa/emiphoto/app.html

![EMIPhoto: relatório fotográfico com fotos numeradas e dados de GPS de cada uma](site/capturas/emiphoto.webp)

- Lê fotografias JPEG e extrai dados de GPS e EXIF, como data, direção e altitude.
- Permite montar relatórios em formato A4, com cabeçalho personalizado, timbre, logotipo, dados do processo, textos, fotografias numeradas e legendas.
- Gera mapas de localização das fotografias, com posição e zoom ajustáveis no próprio relatório e possibilidade de sobreposição de camadas KML, KMZ, GeoJSON e GPKG.
- Permite cadastrar itens próprios, como logotipos, cargos e timbres, além de editar temas visuais.
- Disponibiliza recursos para salvar e carregar definições, permitindo preservar o trabalho e retomá-lo posteriormente ou em outro computador.

### EMIMap

Mapa de campo para o celular e o computador: posição do GPS, camadas, desenho e edição de feições, medidas e rotas sem internet.

**Acesse:** https://alexandreparente.github.io/emi-pwa/emimap/app.html

![EMIMap: três áreas, uma estrada e pontos de vistoria sobre o OpenStreetMap, com a lista de camadas e a barra de ferramentas](site/capturas/emimap.webp)

- Mostra a posição do GPS (graus e UTM, com a precisão), segue o deslocamento e grava a trilha com a tela acesa; leituras piores que 15 m não entram na trilha.
- Carrega camadas KML, KMZ, GeoJSON e GPKG, que podem ser editadas; FlatGeobuf, só para consulta, em arquivos grandes; e GeoPDF e GeoTIFF como camadas de imagem.
- Desenha e edita polígonos, linhas e pontos, com aderência a vértices e bordas e, se ligada, à posição do GPS; **divide**, mescla e separa feições, com desfazer e refazer. Ao terminar a edição, pergunta se quer salvar ou descartar as alterações.
- Cria camadas novas a partir de outra: buffer (na linha, de um ou dos dois lados), centroide (um por feição ou por parte) e caixa delimitadora (alinhada ao norte ou orientada), da camada inteira ou só das feições selecionadas.
- Mede área, perímetro e comprimento pelo método e nas unidades escolhidos em Configurações (Cálculos e Unidades).
- Mostra a tabela de atributos, com colunas próprias, filtro e pesquisa, e rótulos com o nome e as medidas das feições.
- Vai a uma coordenada geográfica digitada na barra de pesquisa (**Lat, lon**), em graus decimais ou graus, minutos e segundos, e guarda o ponto em uma camada.
- Usa como mapa base o OpenStreetMap, um servidor XYZ cadastrado ou, sem internet, um arquivo PMTiles de imagem; também pode guardar no aparelho os ladrilhos já vistos.
- Reúne as ferramentas em uma barra com quatro grupos: Principal, Edição, Geo e Rótulos.
- Guarda o trabalho no navegador e salva em arquivo, em WGS84: a camada em GeoJSON ou KML, todas as camadas novas ou alteradas em GeoJSON, com área, perímetro e comprimento, e a trilha em GPX.
- **Rota sem internet (protótipo):** o seletor da barra de pesquisa (🔍▾) troca Buscar na camada por Traçar rota, calculada no próprio aparelho, a pé, de bicicleta, de carro, moto ou caminhão, sobre uma rede de ruas do OpenStreetMap (arquivo `.efrb`, gerado com o [roadgraph-router](https://github.com/danieljvsa/roadgraph-router)). Origem no GPS, num endereço cadastrado ou num ponto tocado no mapa; destino num endereço ou num ponto do mapa; os dois aceitam coordenada digitada; distância e tempo, e a rota vira camada de linha. A rede e os endereços se cadastram em Configurações > Rotas. Como gerar a rede: [`packages/map/vendor/roadgraph-router/LEIAME.md`](packages/map/vendor/roadgraph-router/LEIAME.md).

## Como usar

- Utilize o **Chrome** ou o **Edge** em um computador. A impressão em PDF e a geração de GeoPDF dependem do mecanismo de impressão do Chrome.
- Para instalar o aplicativo, abra-o no navegador e clique no ícone de instalação na barra de endereço. Após a primeira visita, o aplicativo inteiro funciona sem internet, em uma janela própria, mesmo nas partes ainda não usadas. Mapas-base e imagens de satélite continuam dependendo de conexão.
- **Privacidade:** os arquivos utilizados (feições, fotografias e definições) são processados no próprio navegador e não são enviados a servidores. A conexão com a internet é utilizada para baixar o aplicativo, os mapas-base e as imagens de satélite.
- Os itens cadastrados em Configurações ficam armazenados no navegador, associados a este site. A limpeza dos dados do site apaga esses itens. Para preservar o trabalho, salve também o arquivo de definições.
- Mapas-base e servidores STAC cadastrados pelo usuário precisam permitir acesso entre sites (CORS). Os serviços incluídos no aplicativo já oferecem esse suporte.

## Complementos

Os complementos acrescentam catálogos aos aplicativos (logotipos, setas de norte, timbres, cargos, temas, modelos e outros itens), sem alterar os que vêm com eles. São instalados em **Configurações > Geral > Instalar complementos** e ficam guardados no navegador, em cada aplicativo.

Um complemento é um pacote `.zip` com a pasta `itens_addons` na raiz e, dentro dela, uma pasta por complemento, com a mesma estrutura da pasta `itens` do aplicativo. Um pacote pode trazer vários complementos:

```text
itens_addons/
  EMI-PB/
    logotipos/   logotipos.json e os .svg listados nele
    timbres/     timbres.json
  OUTRO/
    nortes/      nortes.json e os .svg
    equipe/      cargos.json
```

Para gerar o pacote, compacte a partir da pasta que contém `itens_addons`, para que ela fique na raiz do `.zip`:

```bash
zip -r EMI-PB.zip itens_addons/EMI-PB
```

Também é aceito um pacote com uma pasta em volta de `itens_addons` (`EMI-PB/itens_addons/EMI-PB/...`), como acontece ao compactar uma pasta pelo gerenciador de arquivos.

- São aceitos apenas arquivos `.json` (válidos), `.svg` (com `xmlns` e `viewBox`, sem scripts) e `.css`; os demais são ignorados.
- As listas `.json` do complemento se somam às do aplicativo, que continuam valendo (inclusive o item padrão). Um `.svg` ou `.css` só é usado se o aplicativo não tiver um arquivo com o mesmo nome.
- Instalar de novo um complemento com o mesmo nome substitui a pasta dele. A lixeira, na lista de complementos instalados, remove a pasta.

## Desenvolvimento

Os aplicativos são desenvolvidos em JavaScript com módulos ES, sem bundler ou etapa de build. O ambiente de desenvolvimento requer **Node.js** (versão 18 ou superior) e, para os testes de ponta a ponta, o **Playwright** (`npm install` na raiz) com o **Google Chrome** instalado no sistema (`EMI_NAVEGADOR=chromium` usa o Chromium do Playwright, se baixado com `npx playwright install chromium`).

### Estrutura

```text
packages/
  nucleo/          regras e cálculos comuns, sem tela, rede nem armazenamento (e proj4, jsts, geotiff, pdf-lib, sqljs, ol-wkb)
  plataforma/      leitura de itens/, dados do usuário, service worker
  interface/       componentes sobre o GovBR-DS, CSS e ícones
  modulos/         telas comuns: Configurações, editores, equipe, logotipos, ajuda
  testes/          executor, servidor e testes comuns aos apps
  layout/          EMILayout
  photo/           EMIPhoto
  map/             EMIMap
  android/         app Android do EMIPhoto e do EMILayout (WebView com o site montado; veja packages/android/README.md)
testes/estaticos/  testes do repositório que leem packages/ (dependências entre pacotes)
site/              página inicial do site publicado, capturas de tela (usadas também neste README) guia do usuário (guia/)
                   e dados de exemplo do guia (Dados/)
scripts/           montar.mjs, servir.mjs, testar.mjs, hook-estatico.mjs, medir-carregamento.mjs, montar-apk.mjs,
                   gerar-modelo-tema.mjs, ordenar-itens.mjs, atualizar-roadgraph.mjs, gerar-efrb.mjs, dividir-malha.mjs
                   videos/ (gravador e roteiros dos vídeos do guia; veja scripts/videos/PADRAO.md)
.github/workflows/ pages.yml (publicação no GitHub Pages)
dist/              saída gerada (não versionada)
```

Cada aplicativo contém `app.html`, `manifest.webmanifest` (nome, ícones e versão), `js/`, `css/`, `itens/` (modelos, temas, escalas e listas), `vendor/` (bibliotecas de terceiros) e `tests/`.

Cada pacote compartilhado é copiado para uma pasta com o nome dele em `base/` no aplicativo montado (`dist/emi<app>/base/nucleo/`, `base/interface/`...) e importado como `#nucleo/...`, `#interface/...`, pelo import map de cada `app.html`. O script `scripts/montar.mjs` combina os pacotes compartilhados (`nucleo`, `plataforma`, `interface`, `modulos`, `testes`) e, em seguida, `packages/<app>` em `dist/emi<app>`. Os arquivos não são transformados, e um mesmo caminho em dois pacotes é considerado um erro. O teste `testes/estaticos/pacotes.mjs` confere quem pode importar de quem: `nucleo` não importa de outro pacote; `plataforma` e `interface`, só de `nucleo`; `modulos`, dos três. Geometria (`nucleo/geo/geometria.js`, `utm.js`, `format.js`), leitores de KML, KMZ, GeoJSON e GPKG (`nucleo/vector/`), JSTS e proj4 estão no compartilhado, usados pelo EMILayout e pelo EMIMap.

**Abra sempre os arquivos em `dist/`, nunca diretamente em `packages/`.**

### Comandos

Na raiz do repositório:

| Comando | O que faz |
|---|---|
| `npm run montar` | Monta `dist/emilayout`, `dist/emiphoto` e `dist/emimap`. Para montar apenas um, use `node scripts/montar.mjs layout`, `photo` ou `map`. |
| `npm run servir` | Monta e disponibiliza `dist/` em `http://localhost:8000` (só nesta máquina, 127.0.0.1, sem cache), com os aplicativos em `/emilayout/app.html`, `/emiphoto/app.html` e `/emimap/app.html`. Se o servidor já estiver rodando, só mostra os endereços. |
| `npm run servir-dev` | O mesmo para a versão de desenvolvimento, em `/site/dev/emilayout/app.html`, `/site/dev/emiphoto/app.html` e `/site/dev/emimap/app.html`, com a identificação "(dev)" e os dados separados dos da versão comum, como na publicada em `dev/`. Refaz `dist/site`. |
| `npm test` | Monta e executa os testes dos três aplicativos: primeiro os sem navegador, depois os de ponta a ponta. Mostra só as falhas e um resumo por aplicativo. |
| `npm run test:estatico` | Só os testes sem navegador dos três aplicativos (cerca de 1 s). |
| `npm run test:layout`, `npm run test:photo` e `npm run test:map` | Monta e executa os testes do respectivo aplicativo. |
| `npm run medir:carregamento` | Mede o carregamento inicial em celular, com rede limitada (FCP, tempo até o botão do menu, requisições). Não é teste. |
| `npm run site` | Monta também `dist/site`, conteúdo publicado no GitHub Pages (página inicial e aplicativos, sem testes ou documentação). |
| `npm run modelo-tema:layout` e `npm run modelo-tema:photo` | Regenera `itens/temas/_tema.css` a partir de `campos-tema.js`. |
| `npm run apk`, `npm run apk:photo` e `npm run apk:layout` | Monta o app Android de teste (`dist/apk/emi<app>-<versão>-debug.apk`). Requisitos em [`packages/android/README.md`](packages/android/README.md). |
| `npm run montar-apk-dev` | Monta o app Android de teste da versão em desenvolvimento (`dist/apk/emi<app>-<versão>-dev-debug.apk`), que instala ao lado do comum, com "(dev)" no nome e dados separados. Para um só: `npm run montar-apk-dev -- photo` (ou `layout`, `map`). Refaz `dist/site`. |
| `npm run aab:photo` e `npm run aab:layout` | Monta o pacote assinado para a Play Store (`dist/apk/emi<app>-<versão>.aab`). |
| `npm run roadgraph -- <pasta>` | Recompila o motor de rotas do EMIMap (`packages/map/vendor/roadgraph-router`) a partir do código-fonte do roadgraph-router (requer o `tsc`). |
| `npm run ordenar` | Reorganiza as chaves de temas e modelos editados manualmente, seguindo a ordem padrão. |

Execute novamente a montagem após qualquer alteração em `packages/`.

### Testes

Os testes ficam em `tests/specs/` de cada aplicativo. Os testes compartilhados, em `testes/tests/specs/` (a partir do número 90), são executados em todos os aplicativos; os que dependem de algo que um aplicativo não tem (temas, logotipos, abas de Configurações) não se aplicam a ele.

Há três categorias de testes:

- **Arquitetura (sem navegador):** verifica dependências entre camadas, resolução de imports, uso exclusivo de tokens no CSS, ausência de marcas oficiais e de APIs de extensão (`chrome.*`), licença junto de cada biblioteca de `vendor/`, além dos requisitos mínimos de um PWA, como manifesto, service worker e política de segurança.
- **Funcionais (sem navegador):** verificam geometria, GeoPDF, temas, SVG, itens do usuário e mapas XYZ; no EMIMap, perímetro, divisão, união, exportação e regras do GPS.
- **Ponta a ponta (Playwright):** verificam a abertura da interface, a execução dos fluxos e a ausência de erros no console.

Após alterações nos pacotes compartilhados, execute os testes de todos os aplicativos (`npm test`). Em `dist/emi<app>/tests`, `node run.js [filtro] [--estatico|--navegador] [--detalhe]` executa parte dos testes de um aplicativo.

### Arquitetura em poucas linhas

```text
núcleo ← catálogos, persistência ← interface e seções da barra lateral ← main.js
             editores: dependem apenas do núcleo, dos componentes e da própria pasta
```

- `nucleo/` concentra regras e cálculos, sem interface, rede ou armazenamento. `catalogos/` lê os dados fornecidos com o aplicativo (`itens/`), enquanto `persistencia/` armazena os dados do usuário (IndexedDB). Cada seção da barra lateral fica em uma pasta própria, e `main.js` integra os componentes.
- O código compartilhado não importa módulos dos aplicativos. As dependências específicas são fornecidas por meio de portas (`nucleo/util/portas.js`), preenchidas no `main.js` de cada aplicativo.
- A interface utiliza exclusivamente tokens `--ui-*`, enquanto os documentos impressos utilizam `--rp-*` (`css/tokens.css`). Os seletores do Gov.br Design System (`.br-*`) ficam restritos a `componentes/`, `editores/` e `css/ds-ajustes*.css`.
- Dados e textos oficiais são mantidos em `itens/` (JSON, SVG e CSS), separados do código.

O teste `100-arquitetura` verifica essas regras e falha quando alguma delas é violada.

### Temas

Cada tema é definido por um arquivo CSS com a regra `.rpage[data-theme="id"]`, responsável exclusivamente por declarar variáveis `--rp-*`.

O mecanismo de temas é compartilhado pelo EMILayout e pelo EMIPhoto, mas cada um possui suas próprias variáveis, declaradas em `js/nucleo/tema/campos-tema.js`. Esse arquivo é a fonte única de referência para o editor de temas, o validador e o modelo `itens/temas/_tema.css`.

Para adicionar uma variável, declare-a em `campos-tema.js`, utilize-a em `css/report.css` e execute `npm run modelo-tema:<app>`.

### Publicação

Cada push na branch `main` aciona o fluxo `.github/workflows/pages.yml`, que monta `dist/site` e publica o conteúdo no GitHub Pages. A publicação utiliza o GitHub Actions, configurado em Settings > Pages.

Para lançar uma nova versão, atualize o campo `version` no `manifest.webmanifest` do aplicativo correspondente.

Quem já utiliza o aplicativo recebe a nova versão na próxima visita com internet, pois o service worker prioriza a busca dos arquivos na rede antes de recorrer ao cache. Em rede muito lenta (a página não chega em 2,5 s), a visita abre com a cópia guardada, e a versão nova, trazida em segundo plano, vale a partir da visita seguinte.

O app Android leva o mesmo site montado (`dist/site/emi<app>`): uma versão nova chega aos aparelhos só com um APK ou AAB novo (`npm run apk` ou `npm run aab:<app>`). Consulte [`packages/android/README.md`](packages/android/README.md).

## Licença e créditos

O código é de autoria de Alexandre Parente Lima e está licenciado sob a GNU General Public License, versão 3 ou (a seu critério) qualquer versão posterior (GPL-3.0-or-later; texto em [`LICENSE`](LICENSE)). As versões publicadas antes desta mudança continuam disponíveis sob a licença MIT com que foram distribuídas.

O EMIPhoto é uma obra derivada de [Geotag & EXIF Studio](https://github.com/KuriakinToscan/Geotag_Studio), de Kuriakin Humberto Toscan, distribuído sob a licença MIT; o aviso de copyright e a licença do projeto original continuam em [`packages/photo/LICENSE`](packages/photo/LICENSE), [`packages/layout/LICENSE`](packages/layout/LICENSE) e [`packages/map/LICENSE`](packages/map/LICENSE). O EMILayout foi desenvolvido a partir da estrutura e da interface do EMIPhoto, e o EMIMap, da estrutura dos dois.

As bibliotecas de terceiros estão disponíveis em `vendor/`, cada uma sob a sua própria licença:

- [Gov.br Design System](https://www.gov.br/ds/) (MIT; fonte Rawline sob OFL)
- [Font Awesome Free](https://fontawesome.com/) (ícones sob CC BY 4.0)
- [geotiff.js](https://github.com/geotiffjs/geotiff.js) (MIT)
- [JSTS](https://github.com/bjornharrtell/jsts) (EPL 1.0 ou EDL 1.0, à escolha; usada aqui sob a EDL 1.0, compatível com a GPL)
- [OpenLayers](https://openlayers.org/) (BSD-2; mapa e desenho no EMIMap e leitor de WKB das geometrias dos GeoPackage)
- [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT)
- [PDF.js](https://github.com/mozilla/pdf.js) (Apache-2.0; desenho dos GeoPDF no EMIMap)
- [proj4js](https://github.com/proj4js/proj4js) (MIT)
- [sql.js](https://github.com/sql-js/sql.js) (MIT; leitura do banco dos GeoPackage)
- [GeographicLib](https://geographiclib.sourceforge.io/) (MIT; geodésicas e área elipsoidal no EMIMap)
- [roadgraph-router](https://github.com/danieljvsa/roadgraph-router) (MIT; rotas sem internet no EMIMap)
- [topojson-client](https://github.com/topojson/topojson-client) (ISC)
- [exif-js](https://github.com/exif-js/exif-js) (MIT)

A malha municipal utilizada é fornecida pelo [IBGE](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais.html) (Fonte: IBGE, Malha Municipal).

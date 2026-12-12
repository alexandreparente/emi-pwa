# emi-pwa: arquitetura e método de desenvolvimento

Repositório `emi-pwa`: monorepo de três aplicativos web instaláveis (PWA, JavaScript em módulos ES, GovBR-DS, sem bundler, publicados no GitHub Pages): **EMILayout** (`packages/layout`), **EMIPhoto**
(`packages/photo`) e **EMIMap** (`packages/map`), mais o que eles têm em comum (os pacotes compartilhados `packages/nucleo`, `plataforma`, `interface` e `modulos`, e os testes comuns em `packages/testes`) e o app Android (`packages/android`). Este documento define **como o código é organizado e como
evolui**. O `CLAUDE.md` da raiz é o resumo; o plano de reestruturação em curso está em `docs/plano/indice.md` e as decisões em `docs/adr/`. Quem conhece arquitetura em camadas e módulos por funcionalidade deve reconhecer o desenho. A estrutura de pastas e os comandos
estão no `README.md`. Escreva código, comentários e respostas em português do Brasil.

## 1. Desenho de referência

| Padrão (nome conhecido) | Como aparece aqui |
|---|---|
| **Monorepo com Shared Kernel** (DDD) | os pacotes compartilhados (`nucleo/`, `plataforma/`, `interface/`, `modulos/`) são o núcleo comum; cada app é um pacote que o estende. Nenhum app conhece o outro. |
| **Arquitetura em camadas com regra de dependência** (Clean / Onion / Hexagonal) | as dependências apontam só para dentro: `nucleo ← catalogos, persistencia ← ui e seções ← main` (seção 3). |
| **Ports and Adapters** | `nucleo/` não conhece DOM, rede nem armazenamento: `catalogos/` (catálogos do app, lidos de `itens/`) e `persistencia/` (armazenamento do usuário) são os adaptadores. |
| **Composition Root** | `main.js` de cada app é o único lugar que liga as peças e escolhe as implementações. |
| **Módulos por funcionalidade** (vertical slices) | cada seção da barra lateral é uma pasta (`camadas/`, `imagens/`, `fotos/`, `norte/`...) com tela, regras de uso e ligação. |
| **Plugin / módulo independente** | `editores/` (temas, modelos, galeria, janela de Configurações, Imagens encontradas) funcionam sozinhos e recebem tudo do app por parâmetros. |
| **Injeção de dependência por fábrica** | `criarListaSvg`, `criarTemasOficiais`, `criarPadroes`, `criarItensUsuario`, `criarSaneadores`, `criarEdicao`, `iniciarJanela`, `iniciarGaleria`, `createZoom`: o comum é uma função que recebe a configuração do app. |
| **UI orientada a dados** (declarativa) | a janela de Configurações é gerada de uma descrição (`ui/configuracoes/configuracoes-abas.js` → `editores/configuracoes/montar.js`); o editor de temas, de `campos-tema.js`. |
| **Observer** (publicar/assinar) | `nucleo/util/bus.js`: módulos se avisam por eventos, sem se importar. |
| **Design tokens** | `--ui-*` (interface) e `--rp-*` (papel impresso), em `css/tokens.css`. |
| **Fitness functions** (testes de arquitetura) | os specs de arquitetura, imports e tokens falham quando uma regra daqui é quebrada. |

## 2. Árvore de diretórios

```
emi-pwa/                                raiz do repositório (monorepo)
├── CLAUDE.md                           resumo para o Claude Code (local, fora do git); o detalhe está em docs/. Cada pacote e app
│                                       tem o seu CLAUDE.md, versionado, com as regras da pasta (o montar.mjs não o copia)
├── docs/                               ARQUITETURA.md (este documento), INTERFACE.md (padrão visual e exceções ao DS), adr/, plano/, relatorios/
├── README.md                           visão geral, comandos e scripts
├── package.json                        atalhos npm (montar, servir, site, test, test:*, modelo-tema:*)
├── .github/workflows/pages.yml         publica dist/site no GitHub Pages a cada push na main
├── scripts/
│   ├── montar.mjs                      monta dist/emi<app> = pacotes compartilhados + app (--site monta dist/site, o que vai ao GitHub Pages)
│   ├── testar.mjs                      npm test / test:estatico: monta e roda os specs dos 3 apps (estáticos em Node, depois os de navegador)
│   ├── servir.mjs                      npm run servir: serve dist/ em http://localhost:8000 (só 127.0.0.1); não use outro servidor
│   ├── hook-estatico.mjs               roda os specs estáticos depois de cada edição em packages/ (hook do Claude Code)
│   ├── medir-carregamento.mjs          npm run medir:carregamento: a medida M (primeira visita, rede limitada); não é teste
│   ├── gerar-modelo-tema.mjs           gera itens/temas/_tema.css a partir de campos-tema.js
│   └── lib/imports.mjs                 analisador único de imports (montagem, specs e testes/estaticos/)
├── testes/estaticos/                   specs do repositório que leem packages/ (pacotes.mjs: dependências entre pacotes)
├── site/                               página inicial do site (index.html, leva aos três apps)
├── dist/                               SAÍDA gerada (emilayout/, emiphoto/, emimap/, site/). Não versiona nem edita
└── packages/
    │   Pacotes compartilhados (SHARED KERNEL, divididos por finalidade): o que os três apps usam. Cada um vai para uma
    │   pasta com o nome dele em base/ no app montado (dist/emi<app>/base/nucleo/...) e é importado como #nucleo/... (import map,
    │   docs/adr/0013). Dependências permitidas entre eles: nucleo ← plataforma, interface ← modulos
    │   (spec testes/estaticos/pacotes.mjs).
    ├── nucleo/                         regras sem DOM, sem rede e sem armazenamento
    │   ├── util/ geo/ raster/ vector/ tema/   DOMÍNIO comum: bus, data, svg, mapa-xyz, portas...; warp, crs, cog
    │   └── vendor/                     proj4, jsts, geotiff, pdf-lib
    ├── plataforma/                     APIs do navegador: rede, armazenamento, PWA (importa de nucleo)
    │   ├── sw.js                       service worker (rede primeiro; cópia sem internet ou em rede muito lenta, ADR-0014); vai para a raiz de cada app
    │   ├── itens/                      dados únicos: logotipos/, provedores/ (mapa base), equipe/ (cargos), timbres/; vão para itens/ do app
    │   └── catalogos/ persistencia/ ui/   leitura de itens/; itens do usuário, padrões, saneadores; pwa.js, version.js
    ├── interface/                      componentes e CSS, sem regra de negócio (importa de nucleo)
    │   ├── componentes/                govbr-ds-mod/ (kit sobre o GovBR-DS: select, combobox, upload, toast, mensagem, tooltip, ícones...), dom.js, painel-alternar.js
    │   ├── css/                        tokens, base, sidebar, viewer, settings, gallery, ds-ajustes
    │   ├── vendor/                     govbr-ds, icons
    │   └── ui/                         painel (barra lateral em tela pequena), zoom, menu-tabela
    ├── modulos/                        telas comuns com regra de uso (importa de nucleo, plataforma e interface)
    │   └── equipe/ logotipos/ editores/ ui/   editores: temas, galeria, configuracoes; ui: configuracoes/, help.js, complementos-aba.js
    ├── testes/                         tests/: run.js (executor), servidor.cjs (servidor único) e specs/ que rodam nos três apps
    │                                   (90+; 100 = arquitetura); package.json (o import map para o Node); vão para a raiz do app
    │
    ├── layout/                         EMILayout: cartas imagem (mapas) em PDF
    │   ├── manifest.webmanifest, app.html, assets/icons, LICENSE, README.md
    │   ├── docs/                       especificação funcional
    │   ├── css/                        tokens-app, app, ds-ajustes-app, report, camadas, imagens
    │   ├── itens/                      dados só do layout: modelos, escalas, nortes, stac, rampas, legendas, dados, fontes, temas
    │   ├── js/
    │   │   ├── main.js                 RAIZ DE COMPOSIÇÃO
    │   │   ├── nucleo/                 DOMÍNIO: geo, geopdf, layout, blocos, camadas, raster (o que só o layout usa), render, stac, vector, tema, util
    │   │   ├── catalogos/              escalas, nortes, provedores, temas, json
    │   │   ├── persistencia/           itens-usuario, padroes, preferencias, definicoes
    │   │   ├── inicio/                 partes da raiz de composição (catálogos, equipe, papel, página), chamadas pelo main.js
    │   │   ├── camadas/, imagens/, modelos/, norte/, notas/   SEÇÕES da barra lateral (uma pasta por seção)
    │   │   ├── report/                 dados, fontes, localização, malha IBGE, responsáveis
    │   │   ├── ui/                     ligação com a tela (geopdf: diálogo do GeoPDF); ui/configuracoes/ (configuracoes-abas.js e configuracoes-composicao.js: abas só do layout)
    │   │   └── editores/               modelos/ (editor de modelos de layout), imagens/ (janela Imagens encontradas) e temas/previa.js
    │   └── tests/                      specs/, fixtures/, lib.js
    │
    ├── photo/                          EMIPhoto: relatório fotográfico em PDF
    │   ├── manifest.webmanifest, app.html, assets/icons, LICENSE
    │   ├── css/                        tokens-app, app, ds-ajustes-app, report
    │   ├── itens/temas/                temas oficiais do photo
    │   ├── js/
    │   │   ├── main.js                 RAIZ DE COMPOSIÇÃO
    │   │   ├── nucleo/                 DOMÍNIO: geo, fotos (EXIF, ordem), relatorio, tema, util, aplicativo-estado.js
    │   │   ├── catalogos/              provedores, temas
    │   │   ├── persistencia/           itens-usuario, padroes
    │   │   ├── fotos/, mapas/          SEÇÕES da barra lateral
    │   │   ├── report/                 montagem do relatório (páginas, descrição, responsáveis...)
    │   │   ├── ui/                     ligação com a tela; ui/configuracoes/ (configuracoes-abas.js e configuracoes-composicao.js: abas do photo)
    │   │   └── editores/temas/         previa.js
    │   └── tests/                      specs/, lib.js
    ├── map/                            EMIMap: edição de camadas vetoriais sobre mapa base (Leaflet + Terra Draw), sem portas
    │   ├── manifest.webmanifest, app.html, assets/icons, LICENSE
    │   ├── css/                        tokens-app, app, ds-ajustes-app
    │   ├── vendor/                     leaflet, terra-draw, pdfjs, geographiclib, roadgraph-router, pmtiles, flatgeobuf
    │   ├── js/
    │   │   ├── main.js                 RAIZ DE COMPOSIÇÃO
    │   │   ├── nucleo/, catalogos/, persistencia/
    │   │   ├── camadas/, edicao/, contexto/, rotulos/, gps/, tabela/, pesquisa/, exportar/, mapa/   SEÇÕES
    │   │   └── ui/                     ligação com a tela; ui/configuracoes/ (configuracoes-abas.js e configuracoes-composicao.js)
    │   └── tests/                      specs/, fixtures/, lib.js
    │
    └── android/                        app Android (WebView com o site montado; ver packages/android/README.md)
```

Os apps repetem a mesma divisão em camadas (`nucleo`, `catalogos`, `persistencia`, `ui`/seções, `editores`, `main.js`); a do compartilhado é a mesma, só com o que todos usam. Na montagem, o compartilhado fica em pastas próprias (`dist/emilayout/nucleo/util/bus.js`, importado como `#nucleo/util/bus.js`) e o do app em `js/` (`dist/emilayout/js/nucleo/geo/...`). O spec 100 aplica as mesmas regras às duas árvores.

## 3. Camadas e regra de dependência

Dentro de cada pacote, `js/` segue a mesma estrutura. **Uma camada só importa das que estão à sua esquerda.**

```
nucleo  ←  catalogos, persistencia  ←  ui e seções (cards)  ←  main
                     editores: só de nucleo, componentes e da própria pasta
```

| Pasta | Papel | Pode importar | Não pode |
|---|---|---|---|
| `nucleo/` | domínio: regras e cálculos, funções puras e testáveis (`geo`, `layout`, `render`, `fotos`, `tema`, `util`...) | só `nucleo/` | DOM, `fetch`, `localStorage`, `indexedDB`, estado de tela (o `DOMParser`, leitor de XML, é permitido) |
| `catalogos/` | adaptador de leitura: carrega o que vem com o app (`itens/*.json`, SVG, CSS) | `nucleo/` | tela, armazenamento do usuário |
| `persistencia/` | adaptador de escrita: o que o usuário guarda (IndexedDB por `armazenamento.js`, arquivo de definições) | `nucleo/` | tela, catálogos |
| `ui/` e seções (`camadas/`, `fotos/`, `norte/`, `report/`, `equipe/`...) | apresentação: ligam DOM, regras e dados. Seção = toda pasta de `js/` que não é camada | todas as anteriores, `componentes/`; `ui/` também usa seções | outra seção (use o `bus`, o estado ou um parâmetro dado pelo `main.js`) |
| `editores/` | módulos independentes e reutilizáveis | `nucleo/`, `componentes/`, a própria pasta | `catalogos/`, `persistencia/`, `ui/`, seções: recebem por parâmetro |
| `componentes/` | kit de UI sobre o GovBR-DS (`govbr-ds-mod/`) e utilitários de DOM (`dom.js`) | só `componentes/` e funções puras de `nucleo/` | regras de negócio |
| `main.js` e `inicio/` | raiz de composição (`inicio/`: partes dela, chamadas só pelo `main.js`) | tudo | conter regra de negócio; ser importado por outra camada |

**Regras que valem sempre**
1. A dependência nunca aponta para fora (de `nucleo` para `ui`, de `editores` para o app).
2. Sem estado global escondido: o estado do app é um objeto entregue aos módulos (`st` no layout, `nucleo/aplicativo-estado.js` no photo) e as mudanças se anunciam pelo `bus`.
3. Um módulo faz uma coisa; o arquivo abre com um comentário que diz qual e o que recebe e devolve.
4. Dado é dado: catálogos e textos oficiais ficam em `itens/` (JSON, SVG, CSS), não no código.
5. Todo acesso ao DS (`.br-*`) passa por `componentes/`, `editores/` ou `css/ds-ajustes*.css`; o padrão visual e as exceções ao DS estão em `docs/INTERFACE.md` (ADR-0011).
6. Sem marcas de órgãos públicos (logotipos oficiais, timbres): as listas de `itens/logotipos` e `itens/timbres` saem vazias, e o usuário envia o próprio logotipo e digita o timbre. Nada de marca oficial no código, nos itens nem no `app.html` (spec `101-marcas-oficiais`).
7. É um aplicativo web, não extensão: nada de `chrome.*`, `eval` ou `new Function`; cada app tem `manifest.webmanifest` (fonte única da versão), `sw.js` e a CSP em `app.html` (só scripts do próprio site). Servidores de mapa e STAC precisam permitir CORS (spec `102-pwa`).
8. **Geoprocessamento por biblioteca consagrada (ADR-0015).** Toda operação técnica de geo usa a biblioteca consagrada que já a faz, posta em `vendor/` (seção 8): cálculo geométrico e cartográfico (área, distância, perímetro, buffer, validação, divisão, união, simplificação, recorte), projeções, leitura e escrita de formatos geográficos (vetoriais, raster, ladrilhos, georreferência), rotulagem geográfica, desenho, edição e mapa. Exemplos: JSTS, proj4, GeographicLib, Leaflet, Terra Draw, geotiff.js, PDF.js, pdf-lib, pmtiles.js. Isso evita retrabalho, manutenção e falhas nos casos que a biblioteca já trata. Implementação própria só quando não há biblioteca consagrada que sirva, com aprovação da responsável, justificativa no cabeçalho do arquivo e entrada em `DESVIOS`; o tamanho da biblioteca, sozinho, não justifica (carregue-a sob demanda). A "cola" entre o app e a biblioteca (converter formatos, traduzir mensagens) não conta como implementação própria.

## 4. Onde colocar um código novo

```
É regra ou cálculo sem tela?            → nucleo/
É dado que vem com o app?               → itens/ + catalogos/ (carregador)
É o que o usuário guarda?               → persistencia/
É uma função da barra lateral?          → pasta da seção (uma por seção)
É uma ferramenta reutilizável sozinha?  → editores/ (recebe tudo por parâmetro)
Mais de um app precisa do mesmo?        → pacote compartilhado da finalidade (seção 5), importado por #pacote/
Só um app precisa?                      → fica no app; vai ao compartilhado quando o segundo precisar
```

## 5. Compartilhar entre os apps

1. **Unidade inteira.** Compartilhe o módulo todo, nunca uma parte. Proibido arquivo "meio compartilhado, meio do app".
2. **Diferença = escolha.** Se os apps fazem a mesma coisa de jeitos diferentes, escolha **uma** versão, a mais limpa e simples, e use em todos.
3. **Só varia o que é diferente de verdade**, e varia por **opção ou descrição** passada pelo app (fábrica, `opcoes`, `extras`, descrição de abas). Nunca `if (app === ...)`.
4. **Pasta do pacote.** Cada pacote compartilhado vai para `dist/emi<app>/base/<pacote>/` e é importado como `#<pacote>/...` (import map do `app.html` e `package.json` do app montado, ADR-0013); dentro do mesmo pacote, import relativo. `scripts/montar.mjs` junta os pacotes e o app em `dist/emi<app>`. Um caminho em dois lugares é erro.
5. **Portas, não caminhos.** O compartilhado nunca importa arquivo do app (`montar.mjs` recusa). O que precisa do app chega por `nucleo/util/portas.js`, preenchido uma vez no `main.js` do app (seção 6). `dist/emi<app>` fica autossuficiente e um app pode sair do monorepo.
6. Um app nunca importa do outro nem o compartilhado importa por nome de app.

## 6. Portas (o que cada app entrega ao compartilhado)

Em `main.js`, antes de iniciar qualquer seção, o app chama `registrarPortas({ itensUsuario, padroes, temas, modeloTema, previaTema })` (`#nucleo/util/portas.js`). O registro confere os nomes obrigatórios e falha cedo se faltar algum. As portas são lidas só quando usadas, nunca na importação.

| Porta | O app entrega | Usada por |
|---|---|---|
| `itensUsuario` | `persistencia/itens-usuario.js`: `userCatalog`, `addItem`, `updateItem`, `removeItem`, `KINDS`, `LIMITS`, `isPersistent`, `cleanRole`, `cleanTimbre`, `cleanTimbreName`, `timbreNameFromText`, `findUserLogo` | logotipos, equipe, timbres, Configurações |
| `padroes` | `persistencia/padroes.js`: `padroesDe`, `ehPadrao`, `alternarPadrao` | estrela de item padrão |
| `temas` | `catalogos/temas.js`: `officialThemes`, `temaPadraoOficial`, `cssTemaOficial` | temas |
| `modeloTema` | `MODELO` de `nucleo/tema/campos-tema.js` (grupos = abas do editor) | editor, validador, modelo |
| `previaTema` | `PREVIA` de `editores/temas/previa.js` | editor de temas |

Não são portas de código, e sim arquivos que o app fornece: `js/ui/configuracoes/configuracoes-abas.js` (descrição das abas, roda antes de `main.js`), `css/tokens-app.css` (tokens por app) e `itens/temas/*.css`.

## 7. UI e CSS

- **Uma classe, um lugar.** O CSS do app só tem classes que só ele usa e nunca sobrescreve regra do compartilhado.
  Comum: `tokens`, `base`, `sidebar`, `viewer`, `settings`, `gallery`, `ds-ajustes`. Do app: `tokens-app`, `app`, `ds-ajustes-app`, `report` e arquivos de seções que só ele tem.
- Precisa de valor diferente por app? Crie um token com padrão no compartilhado e defina-o em `tokens-app.css`. Não crie segunda regra.
- Interface só com `--ui-*` (sem hex, rgb, nem tokens do DS direto). O papel (`report.css`, `--rp-*`) e a interface não se misturam. `.br-*` só em `ds-ajustes*.css`, `componentes/` e `editores/`.
- Janela de Configurações: HTML **gerado** (`montar.js`), nunca escrito em `app.html`. Ids: `settings-tab-<aba>`, `settings-panel-<aba>`, `settings-<p>-restaurar|cancel|add|msg|count|list`.
- Item oficial editável: a edição grava uma cópia do usuário com `substitui` (id do oficial) e `base` (impressão), que o substitui na interface; restaurar apaga a cópia. A junção oficial + usuário é sempre `mesclarOficiais`/`listaEfetiva` (`nucleo/util/substituicoes.js`) e a lista usa `fixosEditaveis` (`ui/configuracoes/configuracoes-lista.js`). Vale em STAC, Composições, Legendas, Dados, Fontes, Mapa base, Cargos e Timbres (em Timbres o nome fica fixo); Logotipos, Setas de norte, Temas e Modelos ficam de fora. Clicar num item o mostra no formulário, inativo (`edicao.visualizar*`); o lápis libera a edição. A ordem (subir e descer) e os itens do aplicativo ocultos (olho) ficam no arranjo (`persistencia/criar-arranjos.js`, porta `padroes`), e as listas do aplicativo passam por `arranjar` com as chaves de `entradasEfetivas`.
  Aba comum aos apps = descrição em `configuracoes-abas.js` + formulário em `modulos/ui/configuracoes/comuns.js` + lista em `configuracoes-lista.js`. Aba de um app só = descrição em `configuracoes-abas.js` e lógica em `ui/configuracoes/configuracoes-composicao.js` (opção `extras`).
- Temas: o mecanismo é único e o conteúdo é do app (`--rp-*` diferentes). `campos-tema.js` é a fonte única do editor, do validador e do `_tema.css` gerado.

## 8. Convenções de código

- Módulos ES, imports com extensão `.js`: relativos dentro do mesmo pacote, `#pacote/...` entre pacotes (ADR-0013; mudou o import map, recalcule o hash da CSP nos 3 `app.html`, spec 102). Em `export`, sem desestruturação (`export const a = x.a`): o spec de imports não lê.
- Nomes de domínio em português; funções curtas, uma responsabilidade; comentário de cabeçalho em cada arquivo (o quê, o que recebe, o que devolve).
- Estado: cada app tem um só objeto, `state`, em `nucleo/aplicativo-estado.js` (com `bus` e `requestRefresh`). Seções, `ui/` e `report/` o importam direto; funções de `nucleo/` e unidades compartilhadas (`initLogo`, `initGallery`) o recebem por parâmetro. Nenhuma seção guarda cópia do estado.
- Fábrica em vez de cópia: se dois módulos diferem só em parâmetros, vira uma fábrica no compartilhado.
- Sem retrocompatibilidade: o aplicativo está em desenvolvimento. O formato dos arquivos de definições, de itens do usuário e de modelos muda quando for preciso, e o código não lê formatos antigos nem converte campos. Código novo nasce limpo.
- Ordem das chaves: temas.json, modelos.json e os modelos seguem uma ordem fixa (`nucleo/layout/modelo-chaves-ordem.js`, `#nucleo/util/ordem-chaves.js`); o editor de modelos já grava ordenado. Ao editar um arquivo à mão, rode `npm run ordenar`.
- Sem dependências novas sem necessidade (biblioteca consolidada no lugar de cálculo cartográfico próprio é necessidade: seção 3, regra 8); bibliotecas externas ficam em `vendor/`, cada uma numa pasta própria com a licença (ou, para dados, um `LEIAME.md` com a origem), copiada da mesma versão do arquivo (spec `103-licencas`).

## 9. Testes (pirâmide)

1. **Estáticos (regras de arquitetura):** `100-arquitetura` (camadas, seções, editores e núcleo sem navegador; um só, no compartilhado), `imports` (todo import resolve), `tokens` (CSS), `temas-modelo`. **Toda regra deste arquivo deve ter um spec que a faça valer**; regra nova ⇒ spec novo.
2. **Funcionais de módulo:** geometria, temas, SVG, itens do usuário, mapa XYZ.
3. **Ponta a ponta (Playwright, Chrome do sistema; `EMI_NAVEGADOR=chromium` usa o do Playwright):** a tela abre, o fluxo roda, sem erro no console.
4. Specs comuns ficam em `packages/testes/tests/specs/` (numeração 90+) e rodam nos três apps; os de um app, em `<app>/tests/specs/`; os do repositório (leem `packages/`), em `testes/estaticos/`.
5. Mexeu no compartilhado: rode **os três** apps (`npm test`). Não há regressão visual por captura de tela (ADR-0012): mudança de CSS ou HTML vai para a revisão manual da responsável, com a lista das telas afetadas. Spec só de aparência não entra: os specs conferem regra e comportamento.
6. Mudou `sw.js` ou o carregamento inicial: spec 102 e a medida M (`npm run medir:carregamento`) antes e depois; o spec 115 confere o service worker em rede lenta.
7. Um spec é estático quando `run()` não recebe parâmetro: roda em Node, sem navegador (`npm run test:estatico`). Os que recebem `ctx` abrem o app no navegador (item 3).

## 10. Fluxo de trabalho

1. `node scripts/montar.mjs` (monta `dist/emilayout`, `dist/emiphoto` e `dist/emimap`). **Nunca edite `dist/`.** Para usar, `npm run servir` (monta e serve `dist/` em `http://localhost:8000`, só em 127.0.0.1) e abra `emi<app>/app.html`. Não suba outro servidor.
2. Testes: `npm test` (os três apps), `npm run test:estatico` (só os estáticos, ~1 s), `npm run test:<app>`; ou, em `dist/emi<app>/tests`, `node run.js [filtro] [--estatico|--navegador] [--detalhe]`. O Playwright vem do `npm install` na raiz.
3. Variáveis de tema (`campos-tema.js`): `npm run modelo-tema:<app>` (monta, gera o `_tema.css`, monta de novo). O `_tema.css` é gerado: não edite à mão.
4. Entrega: `node scripts/montar.mjs --site` monta `dist/site` (página inicial e os apps, sem testes); no GitHub, `.github/workflows/pages.yml` faz o mesmo e publica no Pages a cada push na `main`. A versão é a de
   `manifest.webmanifest`. Atualize o `README.md` quando a estrutura mudar, e o `CLAUDE.md` da pasta quando uma regra dela mudar.
5. Só declare pronto com os testes dos três apps passando (`npm test`). Fora do que os testes cobrem: impressão real, GeoPDF, instalação e uso sem internet, camadas grandes.

## 11. Checklists

- **Funcionalidade nova numa seção:** regra em `nucleo/` (com spec) → dado em `itens/` → adaptador → tela na pasta da seção → ligação no `main.js`.
- **Aba de Configurações nova:** item em `configuracoes-abas.js`; se mais de um app usa, formulário em `comuns.js` e lista em `configuracoes-lista.js`; senão, em `configuracoes-composicao.js`.
- **Variável de tema nova:** `campos-tema.js` → uso no `report.css` → `npm run modelo-tema:<app>` → testes.
- **Passar algo ao compartilhado:** conferir que mais de um app usa; escolher uma versão; apagar as cópias; parâmetros para o que difere; rodar os três.
- **Novo app:** pasta em `packages/` com `manifest.webmanifest`; chamar `registrarPortas` no `main.js` (seção 6); `montar.mjs` o descobre sozinho.

## 12. Desvios conhecidos (dívida a pagar, não a copiar)

- Há arquivos finos por app que só repassam ao compartilhado (`persistencia/padroes.js`, `catalogos/temas.js`): candidatos a fábrica única com a configuração em um lugar.
- Os desvios abaixo estão listados em `DESVIOS`, no spec `100-arquitetura`; ao pagar um, tire-o de lá e daqui.
- photo: `report/` importa a seção `mapas/` (desenho, blocos e páginas do mapa), e o desenho do mapa lê a tela direto (`map-zoom-photo`, `show-heading`). O caminho é a seção gravar as opções no estado e o desenho do mapa ir para `report/` ou `nucleo/`.
- `catalogos/temas.js` e `catalogos/provedores.js` juntam os itens oficiais e os do usuário (importam `persistencia/`), e `criar-temas-oficiais.js` e o `provedores.js` do photo preenchem o `<select>` e avisam por toast (importam `componentes/`). O caminho é o catálogo só ler, e a junção e a tela irem para `ui/`.

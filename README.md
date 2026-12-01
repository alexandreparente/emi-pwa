# emi-pwa — EMILayout e EMIPhoto

Repositório com dois aplicativos web instaláveis (PWA, JavaScript em módulos ES, sem bundler) que compartilham componentes e padrões.
Rodam no navegador (Chrome ou Edge), publicados no GitHub Pages: os arquivos do usuário não saem do computador, os itens que ele
guarda ficam no IndexedDB do site e, depois da primeira visita, o app abre sem internet (service worker).

```
packages/
  compartilhado/   o que os dois usam, na mesma posição em que o código o importa
    componentes/govbr-ds-mod/   componentes do Gov.br DS (select, combobox, numero, tooltip, upload, ...)
    vendor/govbr-ds, vendor/icons
    css/                        tokens.css, base, sidebar, viewer, settings, gallery, ds-ajustes (CSS comum; cada app tem tokens-app.css, app.css, ds-ajustes-app.css e report.css)
    itens/provedores/  provedores de mapa base (lista única dos dois apps)
    itens/logotipos/         lista de logotipos (vazia: o usuário envia o próprio)
    sw.js                    service worker (rede primeiro, cache para abrir sem internet)
    js/catalogos/criar-temas-oficiais.js  carregamento dos temas oficiais e do usuário (o app informa select e variáveis obrigatórias)
    js/catalogos/logotipos.js   instância de criarListaSvg para os logotipos
    js/catalogos/criar-lista-svg.js  criarListaSvg: lista oficial de SVGs em itens/<pasta>/
    js/catalogos/ler-provedores.js   leitura de itens/provedores/provedores.json
    css/gallery.css             estilo da galeria de miniaturas
    js/nucleo/util/             mapa-xyz.js (validação do endereço XYZ e da lista de provedores), limpar.js (limpeza de texto e ids de itens do usuário), data.js, svg.js (regras de SVG: svgProblem, conteúdo ativo), substituicoes.js (versão do usuário de um item oficial: mesclarOficiais, listaEfetiva), bus.js
    js/nucleo/tema/             theme-css.js (validador), tema-vars.js (motor), tema-listas.js
    js/editores/temas/          editor de temas genérico (editor, campos, diálogo)
    js/editores/configuracoes/  janela de Configurações: montar.js (gera o HTML das abas a partir de js/ui/configuracoes/html.js de cada app), janela.js (abrir/fechar/abas), item-lista.js (item e lista), edicao.js (estado de edição), apoio.js
    componentes/dom.js          byId, criar, baixarArquivo, fecharPeloFundo (fechar diálogo clicando no fundo)
    js/ui/                      help.js (ajuda), zoom.js (createZoom), menu-tabela.js (menus das tabelas), pwa.js (registra o service worker)
    js/ui/configuracoes/        janela de Configurações: dialogo.js (initUserSettings), base.js (registros e edição), comuns.js (formulários de temas, logotipos, mapas base, equipe, cargos e timbres), lista.js (listas e estrela de padrão); o app acrescenta abas por `extras` (layout: ui/configuracoes/app.js)
    js/logotipos/               logo.js (cartão de logotipos; opções ordenar, alinhamento, escala) e gallery.js
    js/equipe/                  team.js (cargos) e timbre.js (timbres): carregam os itens oficiais e usam persistencia/itens-usuario.js do app
    itens/equipe/, itens/timbres/   cargos.json e timbres.json (únicos)
    js/editores/galeria/        galeria.js (iniciarGaleria: diálogo de miniaturas; o app informa itens, destaque e escolha)
    js/persistencia/            armazenamento.js (IndexedDB), criar-padroes.js (estrela de tema/itens padrão), criar-itens-usuario.js (armazenar, validar e importar itens do usuário), saneadores.js (tema, logotipo, mapa base, equipe, cargo, timbre)
    tests/specs/                specs que valem para os dois (90-102: temas, SVG, galeria, itens do usuário, janela de Configurações, mapa XYZ, tokens, ordem das chaves, arquitetura, marcas oficiais, PWA)
  layout/          EMILayout (cada app tem manifest.webmanifest, app.html, assets/icons, js/, css/, itens/, tests/)
  photo/           EMIPhoto
site/index.html    página inicial do site (leva aos dois apps)
scripts/montar.mjs  monta dist/emi<app> = compartilhado + app (dist/emilayout, dist/emiphoto) e, com --site, dist/site
scripts/gerar-modelo-tema.mjs  gera o modelo de tema (_tema.css) de um app
dist/              saída (não versionar)
```

Sem bundler, cada app precisa de tudo dentro da própria pasta; por isso `scripts/montar.mjs` copia
`packages/compartilhado` e, por cima, `packages/<app>` para `dist/emi<app>` (o app `layout` vira `dist/emilayout`; `photo`, `dist/emiphoto`). Nada é transformado.
Um arquivo que exista nos dois lugares é erro. **Sirva `dist/` por HTTP e abra `emilayout/app.html` ou `emiphoto/app.html`, nunca `packages/<app>`:**

```
python3 -m http.server 8000 -d dist     # http://localhost:8000/emilayout/app.html
```

## Scripts

Todos rodam na raiz do monorepo, com Node. Nos comandos, `<app>` é `layout` ou `photo`; a saída leva o prefixo `emi`.

### `scripts/montar.mjs`: monta os aplicativos

Copia `packages/compartilhado` e `packages/<app>` para `dist/emi<app>`; é o que se abre no navegador e o que os testes usam.

```
node scripts/montar.mjs            # monta os dois (dist/emilayout e dist/emiphoto)
node scripts/montar.mjs layout     # monta um
node scripts/montar.mjs --site     # monta também dist/site: site/index.html e os dois apps sem testes nem docs (GitHub Pages)
```

Quando rodar: depois de qualquer mudança em `packages/` (antes de abrir no navegador ou testar) e, com `--site`, ao publicar uma versão
(a versão vem do `manifest.webmanifest`). Um arquivo com o mesmo caminho no compartilhado e no app é erro.

### `scripts/gerar-modelo-tema.mjs`: gera o modelo de tema

Gera `packages/<app>/itens/temas/_tema.css`, o arquivo que o usuário baixa em Configurações > Temas para criar um tema.
Ele sai de `nucleo/tema/campos-tema.js`, a mesma lista do editor e do validador; por isso o modelo nunca destoa do que o app aceita.
Não edite o `_tema.css` à mão.

Quando rodar: só ao acrescentar, remover ou mudar o padrão de uma variável em `campos-tema.js`. O gerador lê de `dist/` e grava em `packages/`,
então a ordem é montar, gerar e montar de novo:

```
npm run modelo-tema:layout         # = montar layout, gerar-modelo-tema layout, montar layout
npm run modelo-tema:photo
```

Depois rode a suíte do app: o spec `90-temas-modelo.js` falha se uma variável do editor não for usada por nenhum CSS ou código.

### Testes

```
npm run test:layout                # monta e roda os testes (precisa de playwright: NODE_PATH ou npm i)
npm run test:photo
```


## Publicação (GitHub Pages)

`.github/workflows/pages.yml` monta `dist/site` (`node scripts/montar.mjs --site`) e o publica a cada push na `main`
(ou pelo botão *Run workflow*, na aba Actions). Uma vez só, no repositório do GitHub: *Settings > Pages > Build and deployment >
Source* = **GitHub Actions**. O site fica em `https://<usuário>.github.io/<repositório>/`, com os apps em `emilayout/app.html` e
`emiphoto/app.html`; os caminhos são relativos, então funciona em qualquer subpasta. Para publicar uma versão nova, mude `version`
no `manifest.webmanifest` do app e envie à `main`: quem já abriu o app recebe a versão nova na próxima visita com internet
(o service worker busca na rede primeiro).

## Regras

- Dependência: `compartilhado` não importa de nenhum app; um app não importa do outro.
- Um arquivo compartilhado tem que funcionar nos dois apps; antes de mudá-lo, rode os testes dos dois.
- Código usado por um só app fica no app. Mover para `compartilhado` só quando o segundo app precisar.
- Estrutura interna dos apps: a mesma nos dois (abaixo). Dependência: `nucleo ← catalogos/persistencia ← cards/ui ← main`;
  `editores/` só importam de `nucleo/`, de `componentes/` e da própria pasta; uma seção não importa outra (conferido pelo spec `100-arquitetura`).

## Estrutura interna de um app (`js/`)

| Pasta | O que tem | EMILayout | EMIPhoto |
|---|---|---|---|
| `nucleo/` | regras e funções sem interface | `geo`, `layout`, `render`, `blocos`, `camadas`, `raster`, `stac`, `geopdf`, `tema`, `util`, `estado.js` | `geo`, `fotos` (EXIF, ordem), `relatorio` (modelo), `tema`, `util`, `estado.js` |
| `catalogos/` | leitura dos itens que vêm com o app (`itens/*.json`, `vendor/`) | escalas, nortes, temas, provedores, json, pdf-lib (logotipos e leitura de provedores: compartilhado) | provedores (mapa base), temas |
| `persistencia/` | o que o usuário guarda (IndexedDB, arquivo de definições) | `itens-usuario`, `padroes`, `preferencias`, `definicoes` | `itens-usuario`, `padroes` |
| `ui/` | ligação com a tela: seções da barra lateral, Configurações, zoom, ajuda | `ui/*`, `ui/configuracoes/*` | `ui/*`, `ui/configuracoes/*`, `elementos.js`, `definicoes.js`, `aparencia.js` |
| `editores/` | ferramentas independentes | `modelos`, `temas`, `imagens` | `temas` |
| seções (cards) | uma pasta por seção da barra lateral (o layout liga as seções em `inicio/`) | `camadas`, `imagens`, `notas`, `modelos`, `norte`, `report` | `fotos`, `mapas`, `report` |

## Temas

Os dois apps usam o mesmo modelo: um tema é um CSS com uma regra `.rpage[data-theme="id"]` que só define variáveis
`--rp-*` (mais decorações com `::before`/`::after`, se quiser). O `css/report.css` do app usa cada variável com o valor
padrão como alternativa: `var(--rp-cell-border, .15mm solid ...)`.

- Cada app tem `js/nucleo/tema/campos-tema.js` com as variáveis (grupos = abas do editor, tipo, padrão, `obrig`).
  É a fonte única: o editor, o validador (`obrigatorias`) e o modelo `itens/temas/_tema.css` saem dele.
- Para acrescentar uma variável: declare-a em `campos-tema.js`, use-a no `report.css` e, no EMIPhoto, rode
  `npm run modelo-tema:photo` (ou `:layout`) para atualizar `_tema.css` (ver Scripts).
  O spec `90-temas-modelo.js` falha se uma variável do editor não for usada por nenhum CSS ou código.
- A prévia do editor é do app (`js/editores/temas/previa.js`).

- Temas: o mecanismo dos temas oficiais é único (`criar-temas-oficiais.js`); o conteúdo (`itens/temas/*.css`) é de cada app,
  porque os dois usam conjuntos diferentes de variáveis `--rp-*` (definidos no `campos-tema.js` de cada um).

## Diretrizes para IA e agentes

A arquitetura de referência, as regras de dependência, de compartilhamento e de CSS, as portas entre pacotes, os testes e a entrega estão em `CLAUDE.md` (cópia em `AGENTS.md`, para ferramentas que leem esse nome). Mantenha as duas iguais.

# ADR-0013. Pacotes compartilhados em pastas próprias, importados por import map

*Aceita em 11/12/2026, por decisão da responsável (decisão em aberto 10 do plano, antes da F1b). Altera o ADR-0007.*

## Contexto

Depois da F1, cada pacote compartilhado era copiado para o mesmo caminho em que o app o importava. Por isso o pacote
`nucleo` precisava da pasta repetida `nucleo/js/nucleo/`, e um import entre pacotes era um caminho relativo longo
(`../../componentes/...`) que não dizia de qual pacote vinha.

## Decisão

- Cada pacote compartilhado vai para uma pasta com o nome dele dentro de `base/` no app montado (`dist/emi<app>/base/nucleo/`,
  `base/plataforma/`, `base/interface/`, `base/modulos/`); a raiz do app fica só com o que é dele (`app.html`, `js/`, `css/`,
  `assets/`, `vendor/`) e as exceções. Exceções na raiz do app: `sw.js` (o escopo do service worker é a pasta dele), os `itens/`
  da plataforma (uma pasta `itens/` por app) e o pacote `testes` (`tests/` e o `package.json`). A regra está em
  `destinoNoApp`, em `scripts/lib/imports.mjs`.
- Import entre pacotes, ou do app para um pacote: `#pacote/caminho.js`. Dentro do mesmo pacote: relativo.
- O navegador resolve `#pacote/` pelo `<script type="importmap">` de cada `app.html`. O Node (specs) resolve pelo campo
  `imports` do `package.json` que o pacote `testes` põe na raiz do app montado. O `#` no começo é exigência do Node.
- O import map precisa estar escrito no `app.html` (o navegador não aceita arquivo separado). A CSP passa a ser
  `script-src 'self' 'sha256-<hash do import map>'`: libera esse trecho e mais nenhum script escrito no HTML.
- Continua sem transformação: o `montar.mjs` só copia.

## Consequências

- O spec 102 confere que o import map é o único script escrito no HTML, que o hash na CSP bate com ele, que ele vem
  antes do primeiro módulo e que o `package.json` do app diz o mesmo. Mudar o import map exige recalcular o hash.
- O service worker e o worker de rotas do EMIMap não veem o import map: importam por caminho relativo.
- Os specs que conferem regras por caminho (100, 98) leem as pastas novas; o 100 traduz o caminho novo para o lógico
  de antes, para as regras de camada não mudarem.
- Navegadores: Chrome e WebView do Android 89+, Safari 16.4+, Firefox 108+.

## Atualização (2026-12-11)

Os pacotes compartilhados passaram da raiz do app para `base/`, a pedido da responsável, só por organização de `dist/`.
Mudaram o destino em `destinoNoApp` (e `resolver`, para `#pacote/`), o import map e o hash da CSP nos 3 `app.html`, os
links de CSS, o import do `sw.js`, os caminhos relativos do compartilhado para `itens/` e `itens_addons/` (um `../` a mais)
e os caminhos dos specs. O carregamento inicial não mudou (`npm run medir:carregamento`, antes e depois, dentro do ruído).

## Condição de revisão

Um navegador que os usuários precisem e que não aceite import map, ou a CSP com hash se mostrar frágil (o hash quebrado
deixa o app sem abrir).

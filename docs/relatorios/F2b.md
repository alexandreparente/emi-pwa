# Relatório da F2b: conformidade com o GovBR-DS

*11/12/2026 · branch `reestruturacao` · 16 commits (`e8c68f6`..`12259e6`) e este relatório. Base: `4221fc4`.*

## Resultado

Todos os itens C1 a C17 foram decididos pela responsável, um por vez, e aplicados. Ficam 9 exceções registradas em
`docs/INTERFACE.md` (E1 a E9), com a data e o motivo de cada uma. Os componentes passaram a usar só cores do DS, também
nos estados (decisão de 11/12/2026).

| Item | Decisão | O que mudou na tela |
| --- | --- | --- |
| C1 | `--ui-aviso` = `--warning` do DS | amarelo de aviso mais claro (#FFCD07 no lugar de #DDAA01) |
| C2 | exceção E2 | nada (magenta do editor de modelos) |
| C3 | exceção E4 | nada (fonte monoespaçada só onde alinha dígitos) |
| C4 | tamanhos próprios, exceção E6 | testada a escala do DS um degrau abaixo; a responsável voltou a 10, 12, 13, 16 e 18 px (o base passou de 14 para 13 px e o mini de 11,7 para 12 px) |
| C5 | ícones em SVG, nunca caractere | fechar do editor de modelos, etapas do teste STAC; ícones de 26 e 64 px dimensionados por largura e altura |
| C6 | 2, 6 e 10 px mantidos, exceção E7 | nada |
| C7 | literais pelo token mais próximo; geometria do combobox como exceção E8 | 1 a 2 px na Ajuda, editor de temas, editor de modelos, nota da camada principal e imagens encontradas |
| C8 | botões das barras sem superfície (DS), com área de proteção nos soltos | botões flat nas barras; ☰, abas, Desfazer e Refazer com fundo e sombra da barra; zoom sem botão segmentado; Minha posição com GPS ligado: contorno azul de 2 px; perfis e Calcular da rota como botão secundário |
| C9 | botão de 3 pontos das listas com o tamanho do DS | 28 → 32 px |
| C10 | `square.svg` na marca de cor da camada; cantos de 2 px em `--ui-raio-sm` | marca de cor em SVG; célula editável da tabela e texto editável da folha com cantos de 4 px |
| C12 | upload próprio, exceção E9 | nada |
| C14 | exceção E3 | nada (`cor` e `numero`) |
| C15 | nada a remover | o DS não tem regra para `.br-combobox` (conferido por script no CSS do DS); as declarações são do próprio componente |
| C16, C17 | estados pelo DS: hover e pressionado = azul interativo a 16% e 45%, ligado = `--active`, selecionado = `--selected` com texto claro, desabilitado = `--disabled` (0,45) | hover azul em todo lugar; item selecionado das listas em azul forte com texto branco; desabilitado com a mesma opacidade em todo o app |

Fora da lista, pedidos da responsável durante a fase:

- Tela pequena: Configurações e Ajuda (e os botões do rodapé só com ícone) viram o botão circular do DS, 32 px.
- Janelas na interface densa: componentes do DS, rótulos e subtítulos com 13 px como na barra lateral; título da janela
  com 16 px.

- Editor de modelos (pedido na revisão do relatório): as linhas das listas de páginas e de blocos recebem o Tab; Enter
  ou Espaço seleciona, a selecionada tem `aria-current` e o foco volta à linha depois que a lista é refeita. O spec 11
  do EMILayout confere (Tab, Enter na página, Espaço no item Página).

Tokens novos em `tokens.css`: `--ui-hover`, `--ui-pressionado`, `--ui-ligado`, `--ui-selecionado`, `--ui-desabilitado`,
`--ui-hover-sobre-escuro`, `--ui-pressionado-sobre-escuro`, `--ui-espaco-recuo`, `--ui-espaco-amplo`,
`--ui-raio-pilula`, `--ui-flutuante-protecao`, `--ui-flutuante-pressionado`. Saíram `--ui-flutuante-borda`,
`--ui-flutuante-hover-borda` e `--ui-flutuante-ligado-hover`.

## O que mudou

```
git diff --stat 4221fc4..HEAD
 28 files changed, 290 insertions(+), 208 deletions(-)
```

Quase tudo é CSS de `packages/interface/css`, dos componentes e dos apps; JS só em três pontos (ícones em SVG:
`editor-modelos.js`, `configuracoes-composicao.js`, `marca-camada.js`). Novo: `docs/INTERFACE.md`.

## Testes

| App | Estáticos | Navegador | Duração (navegador) |
| --- | --- | --- | --- |
| EMILayout | 26/26 | 13/17 | 97 s |
| EMIMap | 22/22 | 17/17 | 103 s |
| EMIPhoto | 23/23 | 5/7 | 40 s |

As 6 falhas são as antigas (layout 01, 04, 12, 93; photo 05, 93). `npm test` completo: 4 min 4 s, antes das correções
da revisão. Depois delas, rodei de novo os estáticos dos 3 apps e o navegador do EMIMap e do EMILayout (mesmo
resultado); o navegador do EMIPhoto não foi repetido depois da última correção.

Carregamento inicial não mudou (`app.html`, `main.js` e `sw.js` intocados), por isso não há medida M nesta fase.

## Revisão de código

`/code-review medium` no diff da fase achou 5 problemas, todos corrigidos no commit `12259e6`:

1. No menu de modo da pesquisa (EMIMap), o hover e o foco tiravam o fundo azul do item marcado e o texto branco sumia.
2. Hover e pressionado dentro do item selecionado usavam o azul claro em vez do branco do DS (o token resolvia no
   `:root`); agora cada selecionado redefine `--ui-hover` e `--ui-pressionado`.
3. Selo "editado" (Configurações) e miniatura vazia (imagens encontradas) ficavam com texto branco sobre fundo claro no
   item selecionado.
4. A área de proteção dos botões soltos vencia o estado ligado (latente: Desfazer e Refazer não são botões de ligar).
5. Hover sem `@media (hover: hover)` na tabela de atributos e nas linhas de camadas (preso no toque; já existia).

Junto com o item 5, a linha atual da tabela de atributos (EMIMap) e a linha selecionada de camadas (EMILayout), que
tinham ficado de fora do C16, passaram ao selecionado do DS (azul forte, texto branco).

## Specs alterados e por quê

- **110 (V7):** saíram as exceções resolvidas (C7, C10, C17); as que ficaram têm o motivo escrito (geometria do
  combobox, prévia da rampa, item sendo arrastado, camada oculta).
- **EMIMap 01:** conferia a borda de 1 px dos botões da caixa e o ☰ com o fundo dos botões da barra de zoom. Agora
  confere o desenho decidido no C8: botão sem borda e transparente, e o ☰ com o fundo da barra (área de proteção).
- **EMIMap 14:** a marca de cor da camada é lida no `.icone-square` (C10); o tamanho do aviso é comparado com
  `--ui-fonte-sm` em vez de "12px" fixo.

Nenhum spec foi enfraquecido: cada asserção trocada confere o desenho novo com a mesma força.

## Para revisar à mão

- **Barras e botões flutuantes** (3 apps): caixa de ferramentas do EMIMap e do editor de modelos, barra de zoom, ☰,
  abas em tela pequena, Desfazer e Refazer, Minha posição com GPS ligado.
- **Estados:** hover, pressionado e ligado; item selecionado nas listas (fila de fotos, imagens, Configurações, blocos do
  editor de modelos, galeria de logotipos, tabela de atributos, linhas de camadas), passando o mouse sobre ele e sobre os
  botões da linha.
- **Menus da pesquisa e da rota** no EMIMap.
- **Tela pequena:** botões redondos do cabeçalho e do rodapé.
- **Janelas:** Configurações e Ajuda com 13 px; título com 16 px.
- **Ícones:** fechar mensagem do editor de modelos, teste STAC em Configurações, marca de cor da camada.

## Desvios do plano

- O plano previa só as cores do DS nos componentes como meta geral; a responsável a fixou no meio da fase, e ela passou a
  valer também para os estados (C16 virou a troca dos estados, não só a limpeza das sobrescritas).
- O C4 foi aplicado e revertido a pedido da responsável; ficou a exceção E6.
- A página do botão no site do DS não respondeu; o C8 seguiu o CSS do DS que está no projeto e as instruções da
  responsável ("sem superfície", "área de proteção").
- Nenhum desvio de arquitetura novo (`DESVIOS` sem mudança).

## Não verificado

- O CSS do upload do DS não está no projeto; o C12 não foi comparado com ele.
- Contraste do item selecionado: não medido por ferramenta; o branco sobre `--selected` (#2670E8) é a combinação do
  próprio DS.
- Impressão, GeoPDF, instalação e uso sem internet (fora do que os testes cobrem).

## ADR-0001

Nenhuma ferramenta, etapa de build ou dependência nova. Nada aproxima o projeto de um limite da ADR-0001.

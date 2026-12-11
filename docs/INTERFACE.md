# Interface: GovBR-DS em uso e exceções

Meta visual (ADR-0011): o GovBR-DS, com diferença só na geometria de componentes e botões. Cores, tipografia,
espaçamento e estados interativos (hover, pressionado, foco, desabilitado) seguem o DS: nos componentes, só cores do
DS (decisão da responsável, 11/12/2026). Os valores entram pelos tokens `--ui-*` de `packages/interface/css/tokens.css`.
O spec 110 (V7) recusa valor literal de tema fora dos tokens; o spec 98, cor literal e `.br-*` fora do lugar.

## Componentes do DS em uso

CSS do DS carregado pelos `app.html` (`interface/vendor/govbr-ds/components/`): accordion, button, card, carousel,
checkbox, datetimepicker, divider, flatpickr, footer, header, input, item, list, message, modal, radio, select, step, switch,
table, tag, textarea. Componentes do kit (`interface/componentes/govbr-ds-mod/`) sobre o DS: select, combobox,
datetimepicker, acordeão, carrossel, lista de itens, pergunta, toast, mensagem (br-message e feedback fixos, F2c), upload, tooltip; sem equivalente no DS: cor e
número (E3).

Ícones: Font Awesome (a iconografia do DS), em SVG aplicado como máscara (`.icone`, `icone.css`). Nenhum ícone é
caractere de fonte (×, ✓, ■...): decisão da responsável, 11/12/2026 (F2b, C5).

## Exceções registradas

Cada exceção tem item do plano (`docs/plano/F2b.md`), arquivo, motivo e decisão. Exceção nova só com decisão da
responsável; no V7, entra na lista do spec 110 com o número daqui.

| Exceção | Item | Onde | Motivo | Decisão |
| --- | --- | --- | --- | --- |
| E1 | — | botões de ferramenta (`--ui-flutuante-*`) | geometria: quadrados de 40 px com canto de 4 px | plano v2 |
| E2 | C2 | `--ui-destaque-edicao` (magenta), editor de modelos | a marca de seleção precisa contrastar com o azul de seleção | 11/12/2026 |
| E3 | C14 | componentes `cor` e `numero` | o DS não tem equivalente; usam só tokens do DS | 11/12/2026 |
| E4 | C3 | `--ui-fonte-mono`: telemetria e código hex (photo), teclas da Ajuda, endereços (layout) | alinhar dígitos e caracteres | 11/12/2026 |
| E5 | C7 | `select.css`, `padding-right: calc(64px + ...)` | largura da prévia da rampa de cores, não é espaçamento | 11/12/2026 |
| E6 | C4 | `--ui-fonte-*`: 10, 12, 13, 16 e 18 px | a escala do DS não ficou bem na interface densa | 11/12/2026 |
| E7 | C6 | `--ui-espaco-1`, `-3` e `-5`: 2, 6 e 10 px, fora da escala do DS (4, 8, 12...) | densidade da interface; mantidos pela responsável | 11/12/2026 |
| E8 | C7 | `combobox.css`: `padding-right: 29px` (espaço da seta) e `margin-top: -2px` (lista encostada no campo) | geometria do componente, cópia do br-select do DS | 11/12/2026 |
| E9 | C12 | componente `upload` próprio (`.drop-btn`), só com tokens do DS | o upload do DS é envio de formulário: não escolhe pasta nem aceita arrastar sobre a janela | 11/12/2026 |
| E10 | C13 | `toast`: br-message flutuante em posição fixa, some sozinho em 3 s (o erro fica até o X; a mesma regra vale para as mensagens fixas de evento, e o erro fixo também tem o X), `pointer-events: none` fora o X; erro com o ícone `triangle-exclamation` (o conjunto de ícones do projeto não tem o `circle-xmark` do DS) | não cobrir o mapa nem a folha; ícone disponível em vendor/icons | 11/12/2026 |
| E11 | C18 | `br-message` fixo (fora do toast) com o espaço interno do toast (`--ui-mensagem-padding`, 10/14/10/8 px) em vez dos 24 px do DS; ícone `.icone` (máscara SVG) no `feedback`, com 4 px depois dele; erro com o `triangle-exclamation` | interface densa: uma linha de aviso com 38 px, não 66 px; ícones do projeto | 11/12/2026 |

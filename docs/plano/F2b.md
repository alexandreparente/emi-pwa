# F2b. Conformidade com o GovBR-DS

*Parte do plano de reestruturação (v2, 11/12/2026). Índice: [indice.md](indice.md). Verificações V1–V7 e medida M: [verificacoes.md](verificacoes.md).*


A meta visual é o GovBR-DS com diferença apenas na geometria de componentes e botões; cores, tipografia, espaçamento e estados interativos seguem o DS. A auditoria foi feita lendo o CSS (o app renderizado não foi comparado com o DS).

**Protocolo** (skill de projeto `item-ds`, Anexo A):

1. **Lote sem efeito visível:** os itens "Verificar" e os de efeito esperado nulo (C3 levantamento, C5 e C10 se mantidos, C14, C15, C16) são analisados juntos e apresentados num só relatório, com a decisão de cada um.
2. **Itens com efeito visível:** um por vez, na ordem da tabela. O Claude Code mostra a diferença do V2 (esperado, atual, diferença) e espera a decisão.
3. **Aprovado:** ajusta o token ou a regra, um commit por item; a baseline do V2 é atualizada pelo responsável.
4. **Mantido:** entra no registro de exceções em `docs/INTERFACE.md` (item, arquivo, motivo, decisão) e na lista do V7. O item não volta a ser perguntado.

A exceção que a meta permite é a geometria. O primeiro registro, E1, são os botões de ferramenta quadrados (40 px, `border-radius` de 4 px).

**Auditoria:**

| Aspecto | O que o app faz | Situação | Sugestão |
| --- | --- | --- | --- |
| Cores da interface | 38 tokens `--ui-*` de cor apontam para a paleta do DS; nenhuma cor hex/rgb fora do `tokens.css` | De acordo | — |
| Cor de perigo | `--ui-perigo` = `red-vivid-50`, igual ao `--danger` do DS | De acordo | — |
| Cor de aviso | `--ui-aviso` = `yellow-vivid-30`; o `--warning` do DS é `yellow-vivid-20` | Fora (um degrau) | C1 |
| Cor de destaque do editor | `--ui-destaque-edicao` = `magenta-vivid-50`: existe na paleta, mas não é cor semântica | Fora (decidir) | C2 |
| Família tipográfica | `--font-family-base` do DS (Rawline) com fallback do sistema | De acordo | — |
| Fonte monoespaçada | `--ui-fonte-mono`; o DS não define uma | Fora (conferir uso) | C3 |
| Escala tipográfica do DS | `--ui-fonte-mini` 11,66, `-base` 14 e `-maior` 16,8 | De acordo | — |
| Tamanhos de fonte fixos | `--ui-fonte-xs/sm/md/lg/xl` = 10, 12, 13, 16 e 18 px, fora da escala | Fora (5 tokens) | C4 |
| `font-size` literal | 26 px (`map/css/app.css`) e 64 px (`photo/css/app.css`) | Fora (2) | C5 |
| Escala de espaçamento | 4, 8, 12, 16, 24 e 32 via `--spacing-scale-*` | De acordo | — |
| Espaçamentos fora da escala | `--ui-espaco-1` 2 px, `-3` 6 px, `-5` 10 px | Fora (3 tokens) | C6 |
| `px` literais | 9 valores fora do `tokens.css`; 20 e 40 px estão na escala, mas literais | Fora (pequeno) | C7 |
| Geometria dos botões de ferramenta | quadrados de 40 px, `border-radius` 4 px (`--surface-rounder-sm`) | Exceção de geometria (E1) | — |
| Tamanho dos botões de ferramenta | 40 px = `--button-medium`; barra de zoom 32 px = `--button-small` | De acordo | — |
| Borda dos botões de ferramenta | `border-color` cinza (`--ui-borda`) e ícone azul; o secundário do DS usa `--interactive` | Fora (cor) | C8 |
| Demais `br-button` | `border-radius` do DS (pílula, 100em) e alturas 24, 32, 40 e 48 | De acordo | — |
| Botão circular pequeno da fila | `.queue-header-bar .br-button.circle.small` com 28 px | Fora | C9 |
| `border-radius` literais | `9999px` em `base.css`; 2 px e 1 px em `map/css/app.css`; os dois `50%` são círculos | Fora (3) | C10 |
| Componentes do DS em uso | button, input, select, checkbox, list/item, modal, card, accordion, carousel, datetimepicker, tag, textarea | De acordo | — |
| Sobrescritas de componentes do DS | 10 componentes com regras próprias; as maiores: `br-input` 84 declarações, `br-combobox` 70, `br-button` 65, `br-item` 42, `br-select` 34 | Verificar | C16 |
| Componentes do kit sem CSS do DS | `tooltip`, `upload`, `cor`, `numero` próprios; `combobox` montado com `br-input` e `br-list` | Fora do DS (um a um) | C11, C12, C14, C15 |
| Ícones | Font Awesome via `mask-image` de SVG | De acordo (método diferente) | — |
| Foco | `--focus` e `--surface-width-md` do DS | De acordo | — |
| Estado `:disabled` | `opacity` 0,45, 0,55 e 0,6 em três lugares; o DS tem `--disabled` | Fora | C17 |
| Sombras | `--surface-shadow-*`; nenhuma sombra literal fora do `tokens.css` | De acordo | — |
| Mensagens: toast | ver F2c | Parcial | C13 |
| Mensagens: inline | ver F2c | Fora | C18 |

**Sugestões e decisões:**

| ID | Sugestão | Efeito visual esperado | Decisão |
| --- | --- | --- | --- |
| C1 | `--ui-aviso: var(--warning)` (`yellow-vivid-20`) | Amarelo dos avisos um pouco mais claro | Pendente |
| C2 | Manter como exceção (E2): a marca de seleção do editor precisa contrastar com o azul de seleção. Alternativa: `--warning` | Nenhum se mantida | Pendente |
| C3 | Levantar onde `--ui-fonte-mono` é usada; manter a monoespaçada só onde for preciso alinhar dígitos (tabular), senão usar Rawline | A definir | Pendente |
| C4 | Alinhar ao degrau mais próximo da escala do DS, um token por vez: 10 → `down-02` (9,7); 12 → `down-01` (11,7); 13 → `base` (14); 16 → `up-01` (16,8); 18 → `up-01` (16,8) ou `up-02` (20,2) | Menos de 1 px na maioria; 13 → 14 pode quebrar linha na barra lateral | Pendente |
| C5 | Se forem ícone ou ilustração, exceção de tamanho fixo; se forem texto, degrau mais próximo (26 → `up-03`; 64 → `up-08`) | Nenhum se mantidos | Pendente |
| C6 | Arredondar para a escala, um token por vez: 2 → 4 (`half`); 6 → 8 (`base`); 10 → 12 (`baseh`) | Espaçamentos 2 px maiores ou menores em campos e listas | Pendente |
| C7 | 20 px → `--spacing-scale-2xh`; 40 px → `--spacing-scale-5x`; demais (14, 29, 3, 5, −2 px) ao degrau mais próximo; filetes de 1 px e ajustes de alinhamento de ícone como exceção | Ajustes de 1 a 4 px em `base.css`, `combobox.css`, `lista-itens.css`, `photo/css/app.css` | Pendente |
| C8 | `--ui-flutuante-borda: var(--ui-primaria)` (`--interactive`), mantendo a geometria quadrada | Botões flutuantes (zoom, hamburger, voltar, abas, Minha posição, Desfazer/Refazer, caixa de ferramentas do EMIMap) com borda azul | Pendente |
| C9 | `br-button circle small` sem sobrescrita (32 px) | Botões da barra da fila 4 px maiores | Pendente |
| C10 | `9999px` → `--surface-rounder-pill`; 2 e 1 px → `--surface-rounder-sm`, se não forem elementos de desenho do mapa | Nenhum no `9999px`; cantos de 4 px no lugar de 1 e 2 px | Pendente |
| C12 | `upload`: comparar com o componente do DS; adotar o CSS do DS ou registrar exceção | Área de envio com o visual do DS | Pendente |
| C14 | `cor` e `numero` sem equivalente: manter, só com tokens do DS, exceção E3 | Nenhum | Pendente |
| C15 | `combobox`: reduzir as 70 declarações de sobrescrita à geometria, junto com o C16 | Nenhum esperado | Pendente |
| C16 | `br-input`, `br-combobox`, `br-button`, `br-item`, `br-select`: listar cada declaração de cor, borda e fonte, comparar com o CSS do DS (subagente Explore) e propor remover as iguais ao DS (sem efeito) e as diferentes (com efeito), deixando só a geometria | Deve simplificar `combobox.css`, `select.css` e `ds-ajustes*.css` | Pendente |
| C17 | `opacity: var(--disabled)` no lugar de 0,45, 0,55 e 0,6 | `:disabled` com a mesma opacidade em todo o app | Pendente |

**Critério de aceite:** C1 a C17 (exceto os da F2c) com decisão, `docs/INTERFACE.md` com o inventário das famílias do DS em uso e o registro de exceções (E1 em diante), e V7 aceitando só exceções registradas.

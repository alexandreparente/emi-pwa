# Padrões de referência e coerência

*Anexo C do plano de reestruturação. Índice: [indice.md](indice.md).*

## Anexo C. Padrões de referência e coerência

### C.1 Padrões que o plano segue

| Parte do plano | Padrão | Referência |
| --- | --- | --- |
| Pacotes com direção de dependência (seção 4) | Arquitetura em camadas com a *Dependency Rule* | Clean Architecture (R. Martin) |
| Mecanismo das portas (compartilhado não importa de app) | *Ports and Adapters* (arquitetura hexagonal) | A. Cockburn |
| Specs V4, V6, V7 | *Architecture fitness functions* | *Building Evolutionary Architectures* (Ford, Parsons, Kua) |
| Tokens `--ui-*` sobre variáveis do DS | *Design tokens* em níveis: primitivos (DS) → semânticos (app) | W3C Design Tokens Community Group |
| Ordem tokens → base → layout → componentes → ajustes | ITCSS; `@layer` como versão nativa, para depois | H. Roberts; CSS Cascade Layers |
| Separar layout e tema | OOCSS, *separate structure and skin* (aplicado por tokens, não por arquivos duplicados) | N. Sullivan |
| Fases sem mudança de comportamento, commits pequenos | Refatoração em passos pequenos, protegida por teste | *Refactoring* (M. Fowler) |
| V2 regressão visual | *Approval testing* / *golden master* | — |
| Listas de exceções que só diminuem | *Ratchet* | — |
| Menu no HTML estático (D2) | *App Shell* | PRPL (Google) |
| FCP, layout shift, render-blocking | *Critical rendering path*, Core Web Vitals | web.dev |
| D7 | *NetworkFirst* com `networkTimeoutSeconds` | Workbox |
| Botão hamburger com `aria-expanded` | Padrão *disclosure* | WAI-ARIA Authoring Practices |
| `role="status"` e `role="alert"` (C13, C18) | Mensagens de status | WCAG 2.2, critério 4.1.3 |
| Tabela de decisões | *Architecture Decision Records* | M. Nygard |
| Nomes com assunto e papel | Convenção `assunto.papel` | Guia de estilo do Angular (decisão em aberto 12) |

### C.2 Incoerências conhecidas e onde são tratadas

| Incoerência | Tratamento |
| --- | --- |
| "Sem build", mas D4, D5 e D9 são funções de bundler | Limite da ADR-0001: duas delas reabrem a decisão |
| Estrutura de `packages/` diferente da do `dist/` (`nucleo/js/nucleo/`) | Decisão em aberto 10 (import maps) |
| Compartilhado por camada técnica, apps por funcionalidade | Aceito; `funcionalidades` é o único pacote por funcionalidade no compartilhado, e o `CLAUDE.md` dele diz isso |
| Regra do §3.5 contra `.br-*` × centenas de `br-*` no HTML e no JS | Decisão em aberto 11 |
| 7 padrões de mensagem, escalas fora do DS, 3 opacidades de `:disabled` | F2b e F2c |
| Service worker network-first sem timeout num PWA de uso em campo | Medida intermediária após a F0 (D7) |
| Nomes em português e em inglês | Decisão em aberto 3 |

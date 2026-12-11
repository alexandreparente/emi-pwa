# Plano de reestruturação do emi-pwa (v2): índice

*Revisão de 11/12/2026 do plano de 07/12/2026. Este índice tem as metas, as decisões, as regras de condução e uma linha por fase; o detalhe de cada fase está no arquivo dela.*

> **Revisão de 11/12/2026 (F0):** a regressão visual por captura de tela (V2) e a meta M2 saíram do plano por decisão da responsável ([ADR-0012](../adr/0012-sem-regressao-visual.md)). Onde o texto diz "V2 em diff zero", leia: testes dos 3 apps passando e revisão manual das telas listadas no relatório da fase.

## 1. Objetivo

O aplicativo já tem as funções implementadas. O trabalho agora é de **organização**: facilitar a manutenção e o entendimento por humanos, sem mudar funcionalidade. Seis metas, cada uma com critério de aceite verificável:

| # | Meta | Critério de aceite |
| --- | --- | --- |
| M1 | Código compartilhado dividido **por finalidade** em pacotes, com a direção das dependências verificada | Spec de dependências (V4) passando |
| M2 | Um ajuste de CSS se verifica por regressão visual automatizada, e não por revisão manual dos 3 apps | `npm run test:visual` cobre os 3 apps em 2 viewports e mostra as diferenças lado a lado |
| M3 | O botão hamburger do menu aparece no First Contentful Paint (FCP) em viewport de celular, sem depender de JavaScript nem de requisições de dados | Teste V5 passando com JS desabilitado |
| M4 | Nenhum nome de arquivo se repete dentro do mesmo app montado | Spec V6 passando |
| M5 | Tema visual centralizado: todo valor de cor, tipografia, espaçamento, raio e opacidade vem de custom property definida em `tokens-tema.css` (ou do DS) | Spec V7 passando, com lista de exceções em catraca |
| M6 | O visual segue o GovBR-DS; só a geometria (`border-radius` e dimensões) de componentes e botões difere. Cada desvio é corrigido ou registrado como exceção, um a um | Todas as linhas C1–C17 com decisão; exceções em `docs/INTERFACE.md` |

O usuário não deve notar diferença visual, exceto o botão hamburger, que passa a estar presente no FCP. Mudanças de comportamento (dicas, mensagens, `role="alert"`) ficam isoladas na F2c e são aprovadas como mudança de funcionalidade.

**Critério de decisão:** entre duas soluções, vale a menos complexa. Ferramenta nova, etapa de build, arquivo gerado ou regra nova só entram quando um teste ou uma medida mostrar que são necessários.

## 2. Decisões tomadas

| Decisão | Motivo |
| --- | --- |
| Sem bundler | ES modules nativos, sem transpilação: o código-fonte é o que o navegador executa. O `montar.mjs` só copia. Bundler não reduz o custo de verificar o compartilhado. |
| Sem TypeScript e sem `checkJs` | Seria uma ferramenta a mais. (Observação: `// @ts-check` com `jsconfig.json` não exige build nem anotar todo o código; reavaliar se os erros de tipo aparecerem nos relatórios de fase.) |
| Um único tema visual (GovBR-DS) | Manter dois temas é mais código. A centralização em tokens (M5) deixa a troca possível sem manter dois. |
| Sem divisão de cada folha de CSS em layout e tema | Só serviria para trocar o tema, que está fora de escopo; acrescentaria ~10 folhas render-blocking por app e espalharia cada seletor por dois arquivos. A centralização em tokens dá o mesmo ganho. |
| Não publicar o compartilhado como pacote versionado | Trocaria o raio de impacto de 3 apps por divergência de versões entre apps e 3 atualizações a cada ajuste. |
| `montar.mjs` por cópia, mesmo caminho relativo em `dist/` | Funciona, é simples e dispensa reescrever imports. |
| Apagar `AGENTS.md` | É cópia idêntica do `CLAUDE.md`, e o projeto usa só o Claude Code. |
| Sem execução seletiva de testes (`test:afetados`) | Com os testes estáticos rodando uma vez (V3), quase toda mudança relevante é em pacote compartilhado e roda os 3 apps. Seleção errada daria verde falso. Se `npm test` ficar lento, paralelizar por app antes. |
| Medidas de carregamento que acrescentam peça nova (D4, D5, D7, D8b, D9) | Só entram se o `medir:carregamento` mostrar, depois da F0, que o carregamento inicial continua lento. |
| Padrão visual | O DS, com diferença apenas na geometria de componentes e botões. |

### Princípio de arquitetura (ADR-0001)

**Web nativa sem build.** O navegador executa o código-fonte como ES modules nativos; a única etapa entre o código e o `dist/` é a cópia feita pelo `montar.mjs`; o projeto depende de padrões da plataforma web (ES modules, custom properties, service worker, import maps se adotados) e não de ferramentas de transformação.

Toda medida nova é conferida contra este princípio antes de entrar. **Limites que reabrem a decisão:** se duas ou mais entre D4 (`modulepreload` gerado), D5 (concatenação de CSS) e D9 (lazy loading por `import()` com grafo gerado) se mostrarem necessárias, o `montar.mjs` estará virando um bundler feito em casa; nesse ponto, comparar com um bundler que preserve ES modules (por exemplo, esbuild) antes de implementar a terceira.

A partir da F0, cada linha da tabela acima vira um ADR em `docs/adr/` (contexto, decisão, consequências, condição de revisão). O Anexo C lista os padrões de referência e as incoerências conhecidas.

## 3. O que foi medido

As medidas abaixo são **heurísticas por grep e por contagem de propriedades**. Se alguma estiver errada, avisar antes de seguir.

- **Tamanho:** `compartilhado` tem ~5,4 mil linhas de JS e ~1,4 mil de CSS de interface. Layout tem ~7,7 mil de JS, photo ~3,5 mil, map ~5,5 mil.
- **Compartilhado por finalidade (linhas):** `nucleo` (util 523, geo 244, raster 301, vector 410, tema 190); `catalogos` 248; `persistencia` 472; `equipe` 102; `logotipos` 223; `ui` 241 e `ui/configuracoes` 551; `editores` (temas 340, galeria 74, configuracoes 526); `componentes` 119 mais o kit `govbr-ds-mod`.
- **Specs compartilhados:** 18. Pela heurística, 15 são estáticos (rodam em Node, sem navegador) e 3 usam navegador (93, 94, 96). Hoje o `montar.mjs` os copia para cada app, e todos rodam 3 vezes.
- **CSS:** entre 9% e 38% das regras declaram, no mesmo bloco, propriedades de layout e de tema (`viewer.css` 38%, `photo/css/app.css` 31%, `sidebar.css` 28%, `gallery.css` 25%, `layout/css/camadas.css` 24%, `map/css/app.css` 21%). Com a F2 reduzida a tokens, isso deixa de ser um problema a resolver.
- **Classes do DS no markup:** `app.html` usa `br-*` direto (contagens brutas 181, 138 e 80, que incluem caminhos `govbr-ds`). O JS fora do kit também (brutas: layout ~105, photo ~31, map ~34, compartilhado fora do kit ~58). São cerca de 10 famílias: button, input, select, checkbox, list/item, modal, card, combobox, textarea, tag.
- **Regra de `.br-*`:** o §3.5 do `CLAUDE.md` restringe `.br-*`. O spec 98 verifica CSS; não há verificação do `app.html` nem do JS.
- **JS do DS (`core.min.js`, ~226 KB; confirmar o tamanho exato):** só 3 componentes do kit o chamam: `select` (`BRSelect`), `carrossel` (`BRCarousel`) e `datetimepicker` (`BRDateTimePicker`). `acordeao` e `combobox` têm comportamento próprio. No `select.js`, linhas ~173 e ~178 acessam `globalThis.core.BRSelect`; confirmar se há guarda. O `select` já usa o `<select>` nativo como fonte de verdade.
- **Tokens:** 96 custom properties `--ui-*`, com valores que apontam para variáveis do DS (`var(--interactive)`, `var(--spacing-scale-*)`).
- **Testes:** layout 22 specs, photo 9, map 18, compartilhados 18. Não há regressão visual. O executor é sequencial. **A medir na F0:** duração de `npm test`.
- **Servidores:** `tests/lib.js` sobe um servidor Node em `127.0.0.1` com porta livre. `npm run servir` usa `python3 -m http.server`, que escuta em `0.0.0.0` (todas as interfaces).
- **Documentação:** o `CLAUDE.md` ainda descreve dois apps e manda rodar "os dois" conjuntos de testes.

## 7. Fases

Cada fase termina com relatório (skill `relatorio-de-fase`, em `docs/relatorios/<fase>.md`) e **espera aprovação** antes da seguinte. Cada sessão lê este índice, o relatório anterior e só o arquivo da fase corrente.

| Fase | Arquivo | Resumo | Situação |
| --- | --- | --- | --- |
| F0 | [F0.md](F0.md) | Higiene, verificações (V2, V3, V5), `servir.mjs`, medida M, menu no FCP (D1, D2, D3, D6, D8a); medida intermediária do service worker (D7) | Aprovada em 11/12/2026 ([relatório](../relatorios/F0.md)) |
| F1 | [F1.md](F1.md) | Dividir o compartilhado em 4 pacotes sem mexer em imports (gate: V1) | Aprovada em 11/12/2026 ([relatório](../relatorios/F1.md)) |
| F1b | [F1b.md](F1b.md) | Nomes únicos e que dizem o que o arquivo é (gate: V4, V6, V2) | Aprovada em 11/12/2026 ([relatório](../relatorios/F1b.md)) |
| F2 | [F2.md](F2.md) | Tema visual centralizado em tokens (gate: V7, V2) | Aprovada em 11/12/2026 ([relatório](../relatorios/F2.md)) |
| F2b | [F2b.md](F2b.md) | Conformidade com o GovBR-DS, item a item (C1–C17) | Aprovada em 11/12/2026 ([relatório](../relatorios/F2b.md)) |
| F2c | [F2c.md](F2c.md) | Mensagens e dicas: mudança de comportamento (C11, C13, C18) | Aprovada em 11/12/2026 ([relatório](../relatorios/F2c.md)) |
| F3 | [F3.md](F3.md) | Robustez do JS do DS e medidas condicionais (D4, D5, D7, D8b, D9), só se a medida M pedir | Aprovada em 11/12/2026 ([relatório](../relatorios/F3.md)): só o D7 |
| F4 | [F4.md](F4.md) | Documentação final | Concluída, aguardando aprovação ([relatório](../relatorios/F4.md)) |

Anexos: [verificações e medida M](verificacoes.md), [configuração do Claude Code e economia de tokens](claude-code.md), [padrões de referência](referencias.md), [glossário](glossario.md).

## 9. Inter-relações

| Medida | Relaciona-se com | Consequência |
| --- | --- | --- |
| F1 (`montar.mjs` e analisador de imports) | D4, D9, V4 | Um só analisador. D4 e D9 só depois da F1, porque mudam o `dist/` e o V1 é a prova da F1 |
| F1 (pacote `funcionalidades`) | D9 | O pacote é a fronteira do que pode ser lazy loaded |
| F1b (renomeação) | D2, D3, F2 | F0 altera `app.html` e ícones antes, com os nomes antigos; F2 já usa os nomes novos |
| F2 (tokens) | F2b | Os desvios de valor (C4–C7, C10, C17) aparecem no inventário do V7 e são decididos na F2b |
| F2 reduzida | D5 | O número de folhas não aumenta; D5 só se a medida M pedir |
| F3 (guardas de `globalThis.core`) | D8b | Sem as guardas, o `core.min.js` não pode sair do caminho crítico |
| `sw.js` em `plataforma` | D7 | O spec 102 já o cobre; V2 e V5 rodam com o service worker bloqueado |

### Ordem de execução

1. **F0**, com D1, D2, D3, D6 e D8a.
2. **Medida intermediária** do service worker (D7) em rede degradada.
3. **F1**. Gate: V1 sem diferenças.
4. **F1b**. Gate: V4, V6 e V2 em diff zero.
5. **F2**. Gate: V7 e V2 em diff zero.
6. **F2b**, item a item; a baseline do V2 é atualizada pelo responsável a cada aprovação.
7. **F2c**.
8. **Medida M**; F3 e D4, D5, D8b, D9 só se necessário.
9. **F4**.

## 10. Decisões em aberto (confirmar com o responsável)

1. **Aceitar a F2 reduzida** (tokens em vez de dividir cada folha) e a retirada de F3 (contagem de `br-*`), do app "sem tema" e do `test:afetados`.
2. **Nomes dos pacotes:** `nucleo`, `plataforma`, `interface`, `funcionalidades`. Confirmar antes da F1.
3. **Tradução dos 32 nomes em inglês** na F1b: incluir no mapa ou deixar para quando o arquivo for tocado.
4. **Mapa de renomeação:** aprovar `docs/renomeacao.md` antes de aplicar.
5. **`br-*` no HTML estático:** manter (recomendado; sem o CSS do DS as classes são inertes).
6. **Medidas condicionais (D4, D5, D7, D8b, D9):** decididas pela medida M.
7. **Navegação no PyCharm:** `montar --dev` com links simbólicos relativos fica fora, a menos que a F1 e a F1b não resolvam.
8. **EMIMap** (CSS de 1.044 linhas, `vendor` próprio, roteador `.efrb`) não foi examinado em profundidade: revisar na F0 e na F1.
9. **F2b e F2c:** decidir cada item C1–C18.
10. **Import maps antes da F1b.** Um `<script type="importmap">` por `app.html` mapeia prefixos estáveis (`nucleo/`, `plataforma/`, `interface/`, `funcionalidades/`) para os caminhos no `dist/`. Ganho: imports por nome de pacote em vez de `../../`, fim da redundância `nucleo/js/nucleo/`, mover arquivo sem reescrever import, e a mesma estrutura em `packages/` e no `dist/`. Custo: reescrever os imports do compartilhado uma vez (por script, como na F1b) e conferir o suporte do WebView do `android`. Decidir antes da F1b, porque as duas reescrevem imports e devem ser feitas numa só passada.
11. **Fronteira do DS: kit ou vocabulário.** Hoje o `CLAUDE.md` §3.5 restringe `.br-*`, mas há centenas de `br-*` no HTML e no JS. Escolher uma: (a) o kit `govbr-ds-mod` é a fronteira, e `br-*` fora dele é desvio registrado; ou (b) o DS é o vocabulário do projeto, e a regra do §3.5 vale só para CSS (recomendado, coerente com a decisão 5 e com a retirada da antiga F3).
12. **Sufixo de papel nos nomes:** hífen (`configuracoes-marcacao.js`) ou ponto, como no guia de estilo do Angular (`configuracoes.marcacao.js`). O ponto separa assunto e papel sem ambiguidade; o hífen mantém um só separador.

## 11. Fora de escopo

- Funcionalidades novas (exceto o que for aprovado na F2c).
- Bundler, TypeScript, segundo tema, versionamento do compartilhado.
- Divisão de cada folha de CSS em arquivos de layout e de tema.
- Spec "app sem tema" e contagem de `br-*` em JS.
- Execução seletiva de testes.
- Renomear caminhos JS em `dist/` fora da F1b; renomear funções e variáveis.
- Pagar os desvios conhecidos do photo (`report/` importando `mapas/` e outros); seguem em `DESVIOS`.
- Estratégia cache-first para todo o código: perderia a regra de que uma correção chega no carregamento seguinte.

## 12. Como o Claude Code deve conduzir

- Uma fase por vez. No fim de cada uma, rodar a skill `relatorio-de-fase` e parar para aprovação.
- Commits pequenos e reversíveis (um pacote por commit na F1 e na F1b, um item por commit na F2b e na F2c).
- Nunca editar `dist/`. Nunca enfraquecer um spec para fazê-lo passar; se um spec precisar mudar por causa da nova estrutura, explicar no relatório.
- Nunca atualizar a baseline do V2 sem aprovação.
- Entre duas soluções, escolher a menos complexa; se uma medida do plano parecer complexa demais, propor a alternativa antes de implementar.
- Conferir toda medida nova contra a ADR-0001 e citar no relatório se ela aproxima o projeto de um dos limites. Decisão nova ou revista vira ADR.
- Todo arquivo novo recebe nome com assunto e papel, sem repetir nome de outro arquivo do mesmo app.
- Em toda medida de carregamento, anexar ao relatório o resultado da medida M antes e depois.
- `/simplify` só em fases que escrevem código novo (F0, scripts da F1, F3); nunca em fases com V2 em diff zero sobre código movido.

---

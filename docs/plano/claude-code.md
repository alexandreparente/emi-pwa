# Configuração do Claude Code e economia de tokens

*Anexos A e B do plano de reestruturação. Índice: [indice.md](indice.md).*

## Anexo A. Configuração do Claude Code

### A.1 `.claude/settings.json` (versionado)

```json
{
  "permissions": {
    "allow": [
      "Bash(npm test)",
      "Bash(npm run test*)",
      "Bash(npm run montar*)",
      "Bash(npm run medir*)",
      "Bash(npm run servir)",
      "Bash(node scripts/*)",
      "Bash(git mv *)",
      "Bash(git add *)",
      "Bash(git commit *)"
    ],
    "ask": [
      "Bash(*--update-snapshots*)",
      "Bash(npm run test:visual:atualizar*)",
      "Bash(git push *)",
      "Bash(git reset *)",
      "Bash(git rebase *)"
    ],
    "deny": [
      "Edit(/dist/**)",
      "Edit(/packages/**/vendor/**)",
      "Read(/dist/**)",
      "Read(/packages/**/vendor/**/*.min.*)",
      "Read(/tests/**/*-snapshots/**)",
      "Read(/playwright-report/**)"
    ]
  },
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          {
            "type": "command",
            "if": "Edit(/packages/**)",
            "command": "out=$(npm run --silent test:estatico 2>&1) || { echo \"$out\" >&2; exit 2; }",
            "timeout": 60
          },
          {
            "type": "command",
            "if": "Write(/packages/**)",
            "command": "out=$(npm run --silent test:estatico 2>&1) || { echo \"$out\" >&2; exit 2; }",
            "timeout": 60
          }
        ]
      }
    ]
  }
}
```

Observações:

- `Edit(...)` em `deny` cobre também `Write` e redirecionamentos `>` do Bash. Não cobre `cp` ou scripts Node gravando em `dist/`, o que é correto (o `montar.mjs` faz isso). Por isso a regra "nunca editar `dist/`" também fica no `CLAUDE.md`.
- `ask` tem precedência sobre `allow`: `npm run test:visual:atualizar` cai em `ask` mesmo casando com `npm run test*`.
- O hook devolve a saída do `test:estatico` ao Claude Code (exit 2) só quando falha. Se a medida da F0 mostrar que `test:estatico` leva mais de ~10 s, trocar `PostToolUse` por um hook `Stop` que confere `stop_hook_active` para não entrar em laço.
- Testes com navegador e `test:visual` ficam fora de hooks: são lentos demais para cada edição e rodam no relatório de fase.
- Confirmar que `dist/` está no `.gitignore`: a busca do Claude Code respeita o `.gitignore` e deixa de achar cada arquivo 4 vezes (fonte mais 3 cópias).
- Preferências pessoais (modelo, permissões extras) ficam em `.claude/settings.local.json`, fora do git.
- As negações de `Read` existem para economizar contexto (Anexo B): `dist/` é cópia, os `.min.*` do vendor são ilegíveis e caros (só o `core.min.js` tem ~226 KB), e as capturas PNG e o relatório HTML do Playwright são para você abrir, não para o Claude Code ler. Ajuste os caminhos das capturas ao que o Playwright gerar.

### A.2 `CLAUDE.md` por pasta

O Claude Code carrega o `CLAUDE.md` de uma subpasta quando lê arquivos dela. Cada um com 5 a 10 linhas:

| Arquivo | Conteúdo |
| --- | --- |
| `CLAUDE.md` (raiz) | 3 apps; fluxo (editar `packages/`, `npm run montar`, testar); nunca editar `dist/`; usar `scripts/servir.mjs`; protocolo por tipo de mudança; critério de aceite; links para `docs/` |
| `packages/nucleo/CLAUDE.md` | Sem DOM, rede ou armazenamento; não importa nada; mudança afeta os 3 apps: `npm test` |
| `packages/plataforma/CLAUDE.md` | Importa só de `nucleo`; mudança no `sw.js` exige spec 102 e a medida M |
| `packages/interface/CLAUDE.md` | Valores de tema só via tokens (V7); mudança afeta os 3 apps: `npm run test:visual`; sem `@layer`; preservar ordem dos `<link>` |
| `packages/funcionalidades/CLAUDE.md` | Importa de `nucleo`, `plataforma` e `interface`; candidato a lazy loading (D9) |
| `packages/<app>/CLAUDE.md` | O que é exclusivo do app; `npm run test:<app>`; desvios conhecidos |

### A.3 Skills de projeto (`.claude/skills/`)

- **`relatorio-de-fase`**: rodar `npm test`, `npm run test:visual` e, se a fase mexeu em carregamento, a medida M; rodar `/code-review` (esforço `medium`) sobre o diff da fase; escrever o relatório (o que mudou, testes dos 3 apps, resultado do V2, medida M antes e depois, desvios novos, specs alterados e por quê); parar e aguardar aprovação.
- **`item-ds`**: para um item C da F2b ou F2c, aplicar a mudança num commit, rodar o V2, apresentar esperado, atual e diferença, aguardar "aprovar" ou "manter"; se aprovado, pedir a atualização da baseline; se mantido, reverter o commit e registrar a exceção em `docs/INTERFACE.md` e na lista do V7.

### A.4 Skills nativas e subagentes

| Recurso | Uso no plano |
| --- | --- |
| `/code-review` | Dentro de `relatorio-de-fase`, e sobre o script de renomeação da F1b antes de rodar |
| `/simplify` | Só no código novo da F0, dos scripts da F1 e da F3 |
| `/security-review` | F0 (`servir.mjs`) e D7 (service worker) |
| `/init` | Não usar |
| Subagente Explore | Inventário de nomes da F1b; comparação do C16 com o CSS do DS |

## Anexo B. Economia de tokens

O custo de cada turno do Claude Code é, em grande parte, o contexto acumulado: tudo o que foi lido, a saída de cada comando e o histórico da sessão são reprocessados a cada resposta. As regras abaixo atacam o que mais pesa neste plano.

**1. O plano não é lido inteiro a cada sessão.** Este arquivo tem ~45 KB (~12 mil tokens). Na F0, dividir em `docs/plano/indice.md` (metas, decisões, regras da seção 12, uma linha por fase) e um arquivo por fase (`docs/plano/F0.md`, `F1.md`...). Cada sessão lê o índice e só a fase corrente. A tabela de auditoria da F2b fica só em `F2b.md`.

**2. Uma sessão por fase, ou por item na F2b.** Ao fechar uma fase, o relatório vai para `docs/relatorios/<fase>.md` e a sessão termina (`/clear`). A próxima começa lendo o índice, o relatório anterior e a fase nova. Nada de uma sessão longa atravessando fases: o histórico vira custo em todo turno. Na F2b, a skill `item-ds` trabalha um item por sessão, a partir do arquivo de decisões.

**3. `CLAUDE.md` da raiz curto.** Ele é carregado em toda sessão: até ~60 linhas, com links para `docs/` em texto simples (não usar `@docs/...`, que importa o conteúdo inteiro). Os `CLAUDE.md` por pasta só carregam quando a pasta é lida.

**4. Saída de comandos resumida.** Os scripts de teste imprimem só o resumo e as falhas (Playwright com `reporter: 'line'` no terminal e o relatório HTML em arquivo; o executor de specs com uma linha por falha). O V2 imprime só "N capturas diferentes: lista", nunca imagens. O `medir:carregamento` imprime uma tabela curta. Relatórios citam `git diff --stat`, não o diff inteiro.

**5. Scripts fazem o trabalho mecânico; o Claude Code lê o resultado.** Tudo o que hoje é "heurística por grep" vira script com saída tabular: o inventário de literais (V7), a lista de colisões de nomes (V6), a comparação de declarações com o CSS do DS (C16) e o grafo de imports. O Claude Code lê uma tabela de 50 linhas em vez de dezenas de arquivos de CSS.

**6. Não ler o que é cópia, minificado ou imagem.** Ver as negações de `Read` no A.1 e confirmar `dist/` no `.gitignore`.

**7. Pedidos com alvo definido.** "Em `interface/css/tokens/tokens-tema.css`, troque `--ui-aviso` por `var(--warning)`" custa uma fração de "ajuste a cor de aviso", que obriga o Claude Code a procurar.

**8. Modelo e esforço por tipo de fase.** Fases mecânicas (F1, aplicação do mapa da F1b, F2, itens simples da F2b) rodam com Sonnet ou com esforço baixo. Opus e esforço alto ficam para o mapa de renomeação, a F3 e as revisões. Subagentes Explore podem rodar com Haiku.

**9. Revisão onde há risco.** `/code-review` uma vez por fase, não por commit. Na F1 ele é dispensável: o V1 (`diff -r` sem diferenças) já prova a equivalência. Subagentes economizam contexto da sessão principal, mas somam tokens no total: usar só para leituras amplas que um script não resolve.

**10. Hook silencioso.** O hook de testes estáticos só fala quando falha (já está assim no A.1). Se o `test:estatico` passar de ~10 s, mover para o hook `Stop`, que roda uma vez por resposta em vez de uma vez por edição.

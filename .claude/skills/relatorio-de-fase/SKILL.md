---
name: relatorio-de-fase
description: Fecha uma fase do plano de reestruturação (docs/plano/) com testes dos 3 apps, revisão do diff e relatório em docs/relatorios/<fase>.md; depois para e espera a aprovação da responsável.
---

# Relatório de fase

1. Rode `npm test` (estáticos e de navegador dos 3 apps). Registre o resumo de cada app e as falhas, não a saída inteira.
2. Se a fase mexeu em carregamento inicial (`app.html`, `main.js`, `sw.js`, ordem de scripts ou de CSS), rode
   `npm run medir:carregamento` e guarde a tabela de antes e de depois.
3. Rode `/code-review medium` sobre o diff da fase (`git diff <commit-base>..HEAD`). Corrija o que for defeito real.
4. Escreva `docs/relatorios/<fase>.md` com:
   - o que mudou (`git diff --stat <commit-base>..HEAD`, não o diff inteiro) e a lista de commits;
   - testes dos 3 apps (resumo por app, duração);
   - medida M antes e depois, se houver;
   - o que a responsável deve revisar à mão (telas e fluxos afetados; não há regressão visual automatizada);
   - desvios do plano e o porquê; specs alterados e por quê; desvios de arquitetura novos (entradas em `DESVIOS`);
   - o que não foi verificado; medidas por heurística marcadas como tal;
   - se alguma medida aproxima o projeto de um limite da ADR-0001.
5. Atualize a coluna "Situação" da fase em `docs/plano/indice.md`. Faça um commit do relatório.
6. Pare. Apresente o relatório e espere a aprovação antes de começar a fase seguinte.

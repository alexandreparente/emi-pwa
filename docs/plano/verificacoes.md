# Verificações automatizadas e medida M

*Parte do plano de reestruturação. Índice: [indice.md](indice.md).*

Criadas antes de mover qualquer coisa.

- **V1. Equivalência do `dist/` (só na F1).** Montar o `dist/` a partir do commit anterior à F1 numa pasta temporária, montar de novo depois, e comparar com `diff -r` (excluindo `tests/`). Resultado esperado: nenhuma diferença. Não há hash versionado.
- **V2. Regressão visual. Retirada em 11/12/2026 ([ADR-0012](../adr/0012-sem-regressao-visual.md)); texto original mantido como registro.** Playwright `toHaveScreenshot` com `maxDiffPixels: 0` nas fases sem mudança visual. Viewports fixos (desktop 1600×1000, celular 390×844), `animations: 'disabled'`, `caret: 'hide'`, espera de `document.fonts.ready`, service worker bloqueado, tiles de mapa (XYZ) servidos de fixture local ou bloqueados, e `mask` em regiões dinâmicas (número de versão, datas). Capturas dos 3 apps: tela principal, cada aba de Configurações, Ajuda, editor de temas e estados `:disabled`. Rodar sempre no mesmo ambiente (mesma máquina ou a imagem Docker do Playwright), porque a renderização de fontes muda entre sistemas. O relatório HTML do Playwright mostra esperado, atual e diferença. **Atualizar a baseline (`--update-snapshots`) é decisão do responsável.**
- **V3. Testes estáticos uma vez.** `npm run test:estatico` roda em Node, sem montar app nem abrir navegador. Os 3 apps rodam só os specs com navegador.
- **V4. Dependências entre pacotes.** O spec `100-arquitetura` mapeia arquivo → pacote e valida as direções da seção 4, usando o analisador único `scripts/lib/imports.mjs` (reconhece `import` estático e `import()` dinâmico). Também verifica que **todo import relativo resolve para um arquivo existente** no app montado: é a rede de proteção da F1b.
- **V5. Menu sem JS.** Com JavaScript desabilitado, no viewport de celular, o botão hamburger está visível, com caixa delimitadora não nula, e tem nome acessível (`aria-label`).
- **V6. Unicidade de nomes.** Spec estático: nenhum nome de arquivo (JS e CSS) se repete dentro do mesmo app montado. Exceções declaradas: `main.js`, `app.css`, `tokens-app.css`, `ds-ajustes-app.css`. A lista de pendências só diminui.
- **V7. Valores de tema em tokens.** Spec estático da seção 5, com lista de exceções em catraca (só diminui; entrada nova exige item registrado em `docs/INTERFACE.md`).
- **Medida M. `npm run medir:carregamento`** (script manual, não é teste). Dois perfis de rede via Chrome DevTools Protocol: (a) RTT de 150 ms; (b) rede degradada, RTT de 400 ms e ~400 kbit/s. Imprime, por app: FCP, tempo até o botão hamburger visível, número de requisições até o FCP e profundidade da cadeia crítica de requisições. Decide, com número, se D4, D5, D7, D8b e D9 entram.

Comandos finais: `npm test` (inclui V5), `npm run test:estatico`, `npm run test:visual`, `npm run medir:carregamento` (manual), além dos `test:<app>` atuais.

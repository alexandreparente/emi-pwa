# interface (compartilhado)

- Componentes e CSS, sem regra de negócio. Importa só de `nucleo`; `componentes/` só de `componentes/` e funções puras de `nucleo/`.
- CSS só com tokens `--ui-*` de `css/tokens.css` (sem hex, rgb nem token do DS direto): specs 98 e 110. `.br-*` só em `componentes/` e `css/ds-ajustes*.css`.
- Padrão visual: GovBR-DS (ADR-0011). Desvio do DS só com decisão da responsável, registrado em `docs/INTERFACE.md` (E1, E2...).
- Avisos: `toast.js` (flutuante) e `mensagem.js` (fixo na tela), nos 4 tipos do DS; erro com `role="alert"`.
- Ícones em SVG (`.icone`), nunca caractere. Sem regressão visual por captura (ADR-0012): mudança visível vai para a revisão manual, com a lista das telas.
- Mudança aqui afeta os 3 apps: `npm test`.

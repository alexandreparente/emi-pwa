# testes (compartilhado)

- `tests/run.js` (executor), `tests/servidor.cjs` (servidor único dos testes) e `tests/specs/` 90+, que rodam nos 3 apps; vão para a raiz de cada app montado.
- Spec estático: `run()` sem parâmetro (Node). De navegador: `run(ctx)`. Um spec que não se aplica a um app sai cedo (ex.: app sem a aba).
- Regra de arquitetura nova = spec novo (100+, o próximo número livre). Dívida conhecida fica em `DESVIOS` no spec 100 e na seção 12 de `docs/ARQUITETURA.md`.
- Spec confere regra e comportamento; aparência fica para a revisão manual (ADR-0012). Nunca enfraquecer um spec para passar.
- Falhas antigas conhecidas: layout 01, 04, 12, 93; photo 05, 93.

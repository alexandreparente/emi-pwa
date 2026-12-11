# plataforma (compartilhado)

- APIs do navegador: leitura de `itens/` (`catalogos/`), dados do usuário (`persistencia/`), PWA (`ui/pwa.js`, `sw.js`). Importa só de `nucleo` (`#nucleo/...`).
- `sw.js` vai para a raiz de cada app e não vê o import map: importa por caminho relativo. Rede primeiro; cópia sem internet ou em rede muito lenta, com trava de versão (ADR-0014).
- Mudou `sw.js` ou o carregamento: spec 102, spec 115 e `npm run medir:carregamento` antes e depois.
- `itens/` daqui vai para o `itens/` de cada app; dados oficiais ficam em `itens/`, não no código; sem marcas de órgãos públicos (spec 101).
- Mudança aqui afeta os 3 apps: `npm test`.

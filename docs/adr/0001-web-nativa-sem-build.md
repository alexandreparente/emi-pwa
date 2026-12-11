# ADR-0001. Web nativa sem build

*Aceita em 11/12/2026 (plano de reestruturação v2, seção 2).*

## Contexto

Os apps rodam no navegador e em WebView, publicados como arquivos estáticos no GitHub Pages. Uma etapa de build (bundler, transpilação) acrescenta ferramenta, configuração e uma diferença entre o código escrito e o executado.

## Decisão

O navegador executa o código-fonte como ES modules nativos. A única etapa entre o código e o `dist/` é a cópia feita pelo `scripts/montar.mjs`. O projeto depende de padrões da plataforma (ES modules, custom properties, service worker, import maps se adotados), não de ferramentas de transformação. Toda medida nova é conferida contra este princípio antes de entrar.

## Consequências

O código que se depura é o que se escreve. Não há otimização automática do carregamento (concatenação, árvore de módulos pré-carregada); se for preciso, entra como medida explícita e medida.

## Condição de revisão

Se duas ou mais entre D4 (`modulepreload` gerado), D5 (concatenação de CSS) e D9 (lazy loading com grafo gerado) se mostrarem necessárias, o `montar.mjs` estará virando um bundler feito em casa: comparar com um bundler que preserve ES modules (ex.: esbuild) antes de implementar a terceira.

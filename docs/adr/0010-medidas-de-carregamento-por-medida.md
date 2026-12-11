# ADR-0010. Medidas de carregamento só com número

*Aceita em 11/12/2026 (plano de reestruturação v2, seção 2).*

## Contexto

D4, D5, D7, D8b e D9 acrescentam peças novas ao carregamento.

## Decisão

Só entram se a medida M (`npm run medir:carregamento`) mostrar, depois da F0, que o carregamento inicial continua lento; uma de cada vez, com medida antes e depois.

## Consequências

Nenhuma peça nova sem ganho medido.

## Condição de revisão

Resultado da medida M.

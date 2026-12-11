# ADR-0002. Sem bundler

*Aceita em 11/12/2026 (plano de reestruturação v2, seção 2).*

## Contexto

Os três apps somam 86 a 172 módulos por app. Um bundler reduziria o número de requisições, mas não o custo de verificar o compartilhado, que é o problema de manutenção.

## Decisão

Não usar bundler. O `montar.mjs` só copia.

## Consequências

Mais requisições no carregamento inicial; o service worker e, se medido como necessário, `modulepreload` compensam.

## Condição de revisão

Limite da ADR-0001, ou medida M mostrando que o carregamento continua lento depois das medidas D.

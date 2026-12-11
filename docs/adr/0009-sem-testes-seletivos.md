# ADR-0009. Sem execução seletiva de testes

*Aceita em 11/12/2026 (plano de reestruturação v2, seção 2).*

## Contexto

Rodar só os testes afetados por uma mudança encurtaria o ciclo.

## Decisão

Não ter `test:afetados`. Os specs estáticos rodam em ~1 s (`npm run test:estatico`); quase toda mudança relevante é no compartilhado e roda os três apps.

## Consequências

Uma seleção errada daria verde falso; isso não acontece.

## Condição de revisão

Se `npm test` ficar lento: paralelizar por app antes de selecionar.

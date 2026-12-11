# ADR-0006. Compartilhado sem versão própria

*Aceita em 11/12/2026 (plano de reestruturação v2, seção 2).*

## Contexto

Publicar o compartilhado como pacote versionado isolaria os apps de mudanças nele.

## Decisão

Não versionar. Os três apps usam sempre a versão do repositório.

## Consequências

Uma mudança no compartilhado afeta os três apps de uma vez (raio de impacto 3): por isso `npm test` roda os três e a regressão visual cobre os três.

## Condição de revisão

Se um app precisar ficar numa versão antiga do compartilhado por tempo longo.

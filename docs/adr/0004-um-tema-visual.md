# ADR-0004. Um único tema visual (GovBR-DS)

*Aceita em 11/12/2026 (plano de reestruturação v2, seção 2).*

## Contexto

Manter dois temas visuais da interface dobra o CSS a revisar.

## Decisão

Um só tema, o GovBR-DS. Os valores de tema passam por tokens (`tokens-tema.css`), o que deixa a troca possível sem manter dois.

## Consequências

Trocar de tema no futuro é trocar os valores dos tokens, não reescrever folhas.

## Condição de revisão

Pedido real de segundo tema.

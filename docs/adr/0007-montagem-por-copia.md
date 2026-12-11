# ADR-0007. Montagem por cópia no mesmo caminho relativo

*Aceita em 11/12/2026 (plano de reestruturação v2, seção 2).*

## Contexto

Os apps importam o compartilhado por caminho relativo.

## Decisão

O `montar.mjs` copia o compartilhado e o app para `dist/emi<app>`, no mesmo caminho relativo; colisão de caminho é erro. Os imports não são reescritos.

## Consequências

`dist/emi<app>` é autossuficiente. A estrutura de `packages/` difere da de `dist/` (ver decisão em aberto sobre import maps).

## Condição de revisão

Adoção de import maps (decisão em aberto 10 do plano).

*Alterada pelo [ADR-0013](0013-import-maps.md): cada pacote compartilhado vai para uma pasta com o nome dele, importada por import map; a montagem continua sendo só cópia.*

# ADR-0005. Sem divisão de cada folha de CSS em layout e tema

*Aceita em 11/12/2026 (plano de reestruturação v2, seção 2).*

## Contexto

O plano de 07/12 propunha dividir cada folha em `estrutura/` e `aparencia/`.

## Decisão

Não dividir. Cada folha continua com um assunto (região ou componente); a separação vale para os valores, que vêm de tokens.

## Consequências

Evita ~10 folhas render-blocking a mais por app e o mesmo seletor em dois arquivos.

## Condição de revisão

Se a troca de tema voltar ao escopo e os tokens não bastarem.

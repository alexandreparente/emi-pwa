# ADR-0003. Sem TypeScript e sem checkJs

*Aceita em 11/12/2026 (plano de reestruturação v2, seção 2).*

## Contexto

Verificação de tipos pegaria parte dos erros que hoje só aparecem nos testes de navegador.

## Decisão

Não usar TypeScript nem `checkJs`. O motivo é ser uma ferramenta a mais; `// @ts-check` com `jsconfig.json` não exigiria build nem anotar todo o código.

## Consequências

Os erros de tipo continuam sendo pegos pelos specs.

## Condição de revisão

Reavaliar se erros de tipo aparecerem com frequência nos relatórios de fase.

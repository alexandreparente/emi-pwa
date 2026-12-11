# ADR-0012. Sem regressão visual por captura de tela

*Aceita em 11/12/2026, por decisão da responsável durante a F0. Substitui o V2 (e a meta M2) do plano v2.*

## Contexto

O plano v2 previa o V2: capturas de tela com Playwright (`toHaveScreenshot`, `maxDiffPixels: 0`) dos 3 apps, como juiz das fases sem mudança visual. Exigiria o Chromium fixo do Playwright (~170 MB) e manutenção da baseline.

## Decisão

Não ter regressão visual automatizada. A responsável revisa pessoalmente as mudanças visíveis. Os testes de navegador já existentes rodam com o Playwright (pacote npm) no Google Chrome instalado no sistema (`channel: 'chrome'`).

## Consequências

- Onde o plano usava "V2 em diff zero" como gate, valem os testes dos 3 apps mais a revisão manual; cada relatório de fase lista as telas a revisar.
- Fases que movem ou renomeiam muito CSS (F1, F1b, F2) dependem do V1 (`diff -r` do `dist/`) para provar que nada mudou, e da revisão manual quando algo muda.
- Sem `npm run test:visual`, sem baseline versionada e sem a skill `item-ds` com capturas.

## Condição de revisão

Uma regressão visual que escape à revisão manual, ou o volume de mudanças de CSS da F2b ficar grande demais para revisar à mão.

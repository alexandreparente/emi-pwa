# Relatório da F1b: import maps e nomes únicos

*11/12/2026 · branch `reestruturacao`, de `184fbc1` (mapa aprovado) a este relatório · 12 commits.*

## Resultado

- **Import maps (parte A).** Cada pacote compartilhado ocupa uma pasta com o nome dele no app montado
  (`dist/emi<app>/nucleo/`, `plataforma/`, `interface/`, `modulos/`) e é importado como `#nucleo/...`. A pasta repetida
  `nucleo/js/nucleo/` acabou. Decisão registrada no ADR-0013 (altera o ADR-0007).
- **Nomes únicos (parte B).** 57 arquivos renomeados conforme `docs/renomeacao.md`. Nenhum nome de arquivo JS ou CSS se
  repete mais em nenhum dos 3 apps montados (eram 14 no EMILayout, 10 no EMIMap e 4 no EMIPhoto).
- **V6** (spec 109): falha se um nome voltar a se repetir. A lista de pendências começou vazia.
- Os testes dão o mesmo resultado de antes: só as 6 falhas antigas.

## O que mudou

| Commit | O quê |
| --- | --- |
| `18f4518` | Parte A: arquivos movidos para as pastas dos pacotes; imports reescritos por script; import map e CSP com o hash dele nos 3 `app.html`; `packages/testes/package.json` (o mesmo mapa para o Node); specs 02/09, 98, 100, 102 e V4 lendo as pastas novas; ADR-0013 |
| `29b4dfa` a `b616170` | Parte B: um commit por grupo (nucleo, plataforma, modulos, layout, photo, map e os 3 apps juntos), com `git mv` e as referências atualizadas por script (imports, `app.html`, specs, comentários, documentação) |
| `197fa65` | Spec 100 com os nomes novos dos arquivos de entrada dos editores; comentários que citavam só o nome do arquivo |
| `deed741` | V6 (spec 109) |
| `3cbb760` | Documentação (`ARQUITETURA.md`, `TODO.md`, `renomeacao.md`) |

## Testes

- `npm run test:estatico`: V4 ok; 25/25, 21/21 e 22/22 specs estáticos.
- `npm test`: EMILayout 13/17, EMIMap 17/17, EMIPhoto 5/7, com as mesmas 6 falhas da `main` (relatório da F0). ~4 min.
- Os specs que conferem regras por caminho foram testados com violações de propósito numa cópia: o 100 (núcleo
  importando da interface e usando o DOM), o 98 (`.br-*` e cor hex nos CSS das pastas novas) e o V6 (nome repetido)
  apontaram todas.
- Medida M, antes e depois da parte A (3 cargas, mediana): FCP e botão visível iguais, dentro de ±50 ms, nos 2 perfis e
  nos 3 apps; mesmo número de requisições e mesma cadeia até o botão.

## Para revisar à mão

Nada visual deveria mudar. Vale abrir os 3 apps com `npm run servir` e conferir: abertura sem erro, Configurações (todas
as abas), editor de temas, editor de modelos (EMILayout), galeria de logotipos e pesquisa e rota (EMIMap).
Fora dos testes: o WebView do Android (o import map exige Chrome 89 ou mais novo) e o uso sem internet.

## Decisões tomadas e desvios do plano

1. **CSP com hash.** O import map é o único script escrito no `app.html`, liberado pelo hash SHA-256 do conteúdo. Mudar
   o import map exige trocar o hash nos 3 `app.html`; o spec 102 avisa se não bater. Anotado no CLAUDE.md.
2. **`package.json` na raiz do app montado**, vindo do pacote `testes`, só para o Node resolver `#pacote/` nos specs.
   Não vai ao site publicado.
3. **Spec 100 pelo caminho lógico:** para não reescrever as regras de camada, ele traduz o caminho novo para o de antes
   (`nucleo/util/x.js` conta como `js/nucleo/util/x.js`). As regras não mudaram.
4. **Os commits `5ad9ed7` a `b616170` falham no spec 100** (lista de arquivos de entrada dos editores com os nomes
   antigos), corrigido em `197fa65`. Para voltar a um deles isoladamente, aplique também esse commit.
5. **`/code-review` não rodado** no script de renomeação, ao contrário do que o plano pedia. A garantia ficou com os
   testes dos 3 apps, o V4 (todo import resolve) e o V6. Os scripts não ficam no repositório.
6. `coordenadas-formato.js` também formata datas e números; o nome aprovado ficou, mas é candidato a `formato-br.js`
   numa próxima vez que o arquivo for mexido.
7. Os nomes do plano usavam o papel primeiro (`janela-configuracoes.js`); o mapa aprovado usa o assunto primeiro
   (`configuracoes-janela.js`), como a regra de nomes da fase.

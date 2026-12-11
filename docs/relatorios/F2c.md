# Relatório da F2c: mensagens e dicas

*11/12/2026 · branch `reestruturacao` · 7 commits (`c7f7c44`..`1c80582`) e este relatório. Base: `ecc7178`.*

## Resultado

Os três itens de comportamento (C11, C13 e C18) foram decididos pela responsável, um por vez, e aplicados nos 3 apps.
Ficam 2 exceções novas em `docs/INTERFACE.md` (E10 e E11).

| Item | Decisão | O que mudou para o usuário |
| --- | --- | --- |
| C11 | dicas só com Configurações > Geral > **Habilitar dicas**, desmarcada | nenhuma dica (tooltip) por padrão; em tela pequena, nenhuma dica, nem as que antes apareciam sempre. No EMIMap, as orientações ao escolher uma ferramenta seguem a mesma preferência |
| C13 | avisos flutuantes nas 4 variantes do DS; erro fica até ser fechado | 84 chamadas classificadas: confirmação em verde, cautela em amarelo, erro em vermelho, o resto em azul. O erro é anunciado na hora (`role="alert"`), tem um X e não some sozinho |
| C18 | mensagens fixas no padrão do DS | em bloco (`br-message`, fundo claro e ícone): avisos de camada, imagem, layout e catálogo, GeoPDF, barra do editor de modelos, situação da rota. Em linha (`feedback`, fundo forte e texto branco): resultados e erros de Configurações, erros de campo, situação da janela de imagens. Sem a borda lateral de 4 px nem os estilos próprios |

Componente novo: `interface/componentes/govbr-ds-mod/mensagem/mensagem.js` (`criarMensagem` e `definirFeedback`), usado
pelos 3 apps; o `toast.js` usa a mesma tabela de tipos.

Fora da lista, pedidos da responsável durante a fase:

- O erro de leitura de camada do EMILayout saía no aviso flutuante e na barra lateral; agora sai só na barra lateral, e
  a barra rola até ele.
- Configurações e Ajuda na tela pequena: o ícone ficava 4 px fora do centro do botão redondo (margem de 8 px que só
  servia com o texto). Na tela grande, o espaço entre ícone e texto desses dois botões passou de 16 para 8 px, igual ao
  de Salvar e Imprimir.

## O que mudou

```
git diff --stat ecc7178..HEAD
 74 files changed, 499 insertions(+), 230 deletions(-)
```

A maior parte são as chamadas de aviso (um tipo a mais em cada uma) e as mensagens fixas. Os 3 `app.html` mudaram só na
marcação do aviso e das mensagens (`.message-body`, `feedback`, `br-message`); os `main.js`, na preferência de dicas e
na mensagem de falha ao iniciar.

## Testes

| App | Estáticos | Navegador | Duração (navegador) |
| --- | --- | --- | --- |
| EMILayout | 26/26 | 16/20 | 108 s |
| EMIMap | 22/22 | 20/20 | 112 s |
| EMIPhoto | 23/23 | 8/10 | 48 s |

`npm test` completo, depois das correções da revisão. As 6 falhas são as antigas (layout 01, 04, 12, 93; photo 05, 93).

## Medida M (carregamento inicial)

Os `app.html` e `main.js` mudaram, por isso medi antes (`ecc7178`) e depois (`afb9b61`), mediana de 3 cargas:

| App | FCP (a) antes → depois | FCP (b) antes → depois | Requisições até o FCP (a) |
| --- | ---: | ---: | ---: |
| EMILayout | 1732 → 1728 ms | 9264 → 9232 ms | 83 → 83 |
| EMIMap | 1248 → 1256 ms | 7544 → 7608 ms | 69 → 69 |
| EMIPhoto | 1568 → 1560 ms | 7944 → 7976 ms | 113 → 114 |

Perfil (a): RTT 150 ms, 10 Mbit/s; (b): RTT 400 ms, 400 kbit/s. As diferenças (até 64 ms) estão dentro da variação entre
cargas; a cadeia até o botão continua com 3 passos. O `mensagem.js` novo entra como módulo importado por quem o usa (1
requisição a mais no EMIPhoto, perfil a).

## Revisão de código

`/code-review medium` no diff da fase achou 8 problemas, todos corrigidos no commit `1c80582`:

1. Com uma janela (modal) aberta, o aviso de erro ficava atrás dela, ilegível, e o X não respondia; como o erro não some
   sozinho, ficava preso. Agora o aviso vai para dentro da janela aberta, acima do `.br-modal`.
2. Erro de leitura de camada (EMILayout) fora da vista, se a barra lateral estivesse rolada: a barra agora rola até ele.
3. Falha no download (imagens encontradas) saía em azul: agora em vermelho, anunciada.
4. Erros do editor de modelos (importar, partir de um modelo) saíam em amarelo: agora em vermelho.
5. Mensagens de edição e seleção em Configurações ("selecionado: use Exportar…") saíam como sucesso: agora em azul.
6. Erro de nome da camada no EMIMap ficou sem o ícone: agora pelo `definirFeedback`.
7. Apagar uma mensagem em linha trocava o papel dela para alerta: agora só esconde.
8. O leitor de tela pode ignorar a troca de papel de uma região que já existe: quando o aviso passa de status a erro (ou
   o contrário), entra um elemento novo, já com o papel certo.

## Specs novos e alterados

- **111 (novo, 3 apps):** dicas desligadas por padrão, ligadas pela preferência, nenhuma em tela pequena.
- **112 (novo, 3 apps):** cor, ícone e papel de cada tipo de aviso; erro fica até o X, só o X recebe cliques; também
  com a janela de Configurações aberta.
- **113 (novo, 3 apps):** `br-message` e `feedback` com a cor e o ícone de cada tipo, erro com `role="alert"`, mensagem
  vazia escondida.
- **EMILayout 07:** o tooltip só aparece com as dicas ligadas (C11); o spec liga a preferência antes de passar o mouse.
- **EMIPhoto 01:** o texto do aviso passou de `.message-title` para `.message-body` (C13).
- Um spec de aparência (114, botões redondos) foi escrito e retirado a pedido da responsável: aparência fica para a
  revisão manual.

Nenhum spec foi enfraquecido.

## Para revisar à mão

- **Dicas:** Configurações > Geral > Habilitar dicas, ligada e desligada; tela pequena sem dicas.
- **Avisos flutuantes:** um de cada cor; erro com o X; erro com Configurações aberta (por exemplo, remover um item sem
  conseguir salvar).
- **Mensagens fixas:** EMILayout > Dados Vetoriais com um arquivo inválido e com uma camada com avisos de geometria;
  "não cabe no bloco"; Configurações > adicionar sem nome e adicionar com sucesso; teste do servidor STAC; editor de
  modelos > Salvar e importar um arquivo inválido; janela do GeoPDF; imagens encontradas (Adicionar e Baixar); rota no
  EMIMap (sem rede de ruas, com o botão da mensagem); nome de camada vazio no EMIMap.
- **Tela pequena:** Configurações e Ajuda com o ícone no centro.

## Desvios do plano

- Pedidos fora da lista, aplicados com a aprovação da responsável: erro de camada só na barra lateral e ícones de
  Configurações e Ajuda (acima).
- Nenhum desvio de arquitetura novo (`DESVIOS` sem mudança). Exceções de interface novas: E10 (aviso flutuante: posição
  fixa, tempo na tela, só o X recebe cliques, ícone de erro) e E11 (espaço interno das mensagens em bloco, ícone no
  `feedback`).

## Não verificado

- Leitor de tela real (NVDA, Orca): os testes conferem `role` e `aria-live`, não o anúncio.
- O ícone de erro do DS (`circle-xmark`) não está no conjunto de ícones do projeto; o erro usa o triângulo (E10).
- Impressão, GeoPDF, instalação e uso sem internet (fora do que os testes cobrem).

## ADR-0001

Nenhuma ferramenta, etapa de build ou dependência nova. Um módulo novo (`mensagem.js`, 54 linhas); a medida de
carregamento não mudou. Nada aproxima o projeto de um limite da ADR-0001.

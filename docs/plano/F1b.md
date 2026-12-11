# F1b. Nomes únicos e que dizem o que o arquivo é

*Parte do plano de reestruturação (v2, 11/12/2026). Índice: [indice.md](indice.md). Verificações V1–V7 e medida M: [verificacoes.md](verificacoes.md).*


**Escopo:** (1) as colisões dentro de um app montado (14 no EMILayout, 10 no EMIMap, 4 no EMIPhoto); (2) os nomes que enganam sobre o conteúdo (ex.: `dialogo.js` que só devolve HTML). A tradução dos 32 nomes em inglês para português é a decisão em aberto 3: entra no mesmo mapa só se aprovada, porque o custo de revisão do mapa cresce com cada linha.

**A regra de nomes:**

1. O nome diz o assunto e o papel, em minúsculas e com hífen (kebab-case): `janela-configuracoes.js`, `editor-temas-marcacao.js`. Termos técnicos consagrados (zip, kml, svg, stac, xyz, pdf) ficam como são.
2. Nenhum nome se repete dentro do mesmo app montado, em JS e em CSS.
3. Papéis que se repetem têm sufixo fixo, registrado em `docs/ARQUITETURA.md`: `-marcacao` (função que só devolve string de HTML), `-estado` (guarda estado), `-lista`, `-cartao`.
4. Os pontos de extensão que cada app tem uma vez (`main.js`, `app.css`, `tokens-app.css`, `ds-ajustes-app.css`) são exceções declaradas no V6.

**O processo:**

1. O Claude Code lê os arquivos (subagente Explore, para não carregar ~254 arquivos no contexto principal) e escreve `docs/renomeacao.md`: tabela hoje → proposta, por pacote, com o motivo de cada nome. O responsável aprova antes de qualquer mudança.
2. Um script aplica o mapa aprovado: `git mv`, reescrita dos imports, dos `<script>` e `<link>` dos `app.html`, das referências nos specs e na documentação. Um pacote por commit. `/code-review` sobre o script antes de rodá-lo.
3. Criar o V6, com as pendências na lista de exceções.

Exemplos de partida, a confirmar lendo cada arquivo:

| Hoje | Proposta | Motivo |
| --- | --- | --- |
| `ui/configuracoes/dialogo.js` (compartilhado) | `janela-configuracoes.js` | monta o `<dialog>` das Configurações |
| `editores/temas/dialogo.js` (compartilhado) | `editor-temas-marcacao.js` | só devolve o HTML da janela do editor de temas |
| `ui/configuracoes/html.js` (nos 3 apps) | `abas-configuracoes.js` | as abas de Configurações de cada app |
| `ui/configuracoes/app.js` (nos 3 apps) | `composicao-configuracoes.js` | cada app monta a janela comum com as próprias abas |
| `camadas/card.js`, `imagens/card.js`, `notas/card.js` (layout) | `cartao-camadas.js`, `cartao-imagens.js`, `cartao-notas.js` | um cartão por arquivo, nomeado pelo assunto |
| `nucleo/estado.js` (nos 3 apps) | `estado-aplicativo.js` | estado e barramento de eventos do app |
| `editores/modelos/estado.js`, `ui/estado.js` (layout) | `editor-modelos-estado.js`, `estado-da-tela.js` | estado do editor; estado derivado do documento |
| `nucleo/util/zip.js`, `nucleo/vector/zip.js`, `nucleo/fotos/zip.js` | `leitor-zip.js`, `leitor-kmz.js`, `fotos-de-zip.js` | três leitores diferentes com o mesmo nome |
| `nucleo/geopdf/dados.js`, `nucleo/util/dados.js`, `report/dados.js` (layout) | `dados-geopdf.js`, `dados-blocos.js`, `cartao-dados.js` | três assuntos com o mesmo nome |

**Critério de aceite:** V6 passando, testes dos 3 apps passando, V4 (imports resolvidos) passando, V2 em diff zero e a documentação citando os nomes novos. Risco médio: toca muitos arquivos, por isso o mapa é aprovado antes e o script cuida dos imports. Evitar branches paralelas abertas durante esta fase.

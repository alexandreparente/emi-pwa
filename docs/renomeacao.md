# F1b: import maps e mapa de renomeação (para aprovação)

*11/12/2026 · **aprovado e aplicado** (relatório: `docs/relatorios/F1b.md`) · decisões: import maps sim (decisão 10), tradução só quando o arquivo for mexido (decisão 3,
em `docs/TODO.md`), sufixo de papel com hífen (decisão 12).*

## Parte A. Import maps e a estrutura do `dist/`

### Como fica

Cada pacote compartilhado passa a ocupar uma pasta com o próprio nome no app montado, e os imports entre pacotes usam o
nome do pacote:

| Hoje | Depois |
| --- | --- |
| `packages/nucleo/js/nucleo/util/bus.js` → `dist/emi<app>/js/nucleo/util/bus.js` | `packages/nucleo/util/bus.js` → `dist/emi<app>/nucleo/util/bus.js` |
| `packages/interface/css/base.css` → `dist/emi<app>/css/base.css` | `packages/interface/css/base.css` → `dist/emi<app>/interface/css/base.css` |
| `import { bus } from '../../nucleo/util/bus.js'` (no app) | `import { bus } from '#nucleo/util/bus.js'` |
| `import { byId } from '../../componentes/dom.js'` | `import { byId } from '#interface/componentes/dom.js'` |

- Cada `app.html` ganha um `<script type="importmap">` com quatro linhas (`#nucleo/`, `#plataforma/`, `#interface/`, `#modulos/`).
- O mesmo mapa vai num `package.json` (campo `imports`) na raiz do app montado, para os specs que importam módulos no Node.
  O `#` no começo é o que o Node exige nesse campo; o navegador aceita o mesmo nome.
- Dentro de um pacote, os imports continuam relativos (`./x.js`).
- O código do app continua na raiz (`js/`, `css/`, `itens/`), como hoje.
- O app pode sair do monorepo como antes: `dist/emi<app>` continua autossuficiente.

### Exceções (ficam onde estão hoje no `dist/`)

- `sw.js` fica na raiz do app, porque o escopo do service worker é a pasta dele. O service worker continua com import
  relativo, porque import map não vale dentro de worker.
- `itens/` de `plataforma` fica junto com os `itens/` do app, na raiz: os catálogos e os complementos (`itens_addons/`)
  contam com uma pasta só.
- `testes/tests/` continua em `tests/`.
- O worker de rotas do EMIMap (`map/js/pesquisa/trabalhador.js`) também não vê o import map, mas só importa do `vendor/` do próprio app, que não muda de lugar.

### O que isso custa

1. **CSP:** import map só pode ser escrito dentro do `app.html` (o navegador não aceita arquivo separado), e a CSP de hoje
   (`script-src 'self'`) bloqueia qualquer script escrito no HTML. É preciso pôr o hash SHA-256 do import map na CSP
   (`script-src 'self' 'sha256-...'`). Continua sem script de fora e sem `eval`, mas o spec 102 ("app.html sem script
   embutido") muda para "só o import map, com o hash certo". Um spec confere que o hash bate.
2. **Caminhos no `app.html`:** os `<link>` de CSS e os `<script src>` do `vendor` compartilhado mudam de pasta (ex.:
   `css/base.css` → `interface/css/base.css`). A ordem dos `<link>` não muda.
3. **Caminhos no código:** o `pdf-lib` (de `nucleo/vendor`) carregado por `plataforma`, e os catálogos que leem `itens/`,
   precisam de conferência um a um. A lista sai de um script.
4. **Specs:** os que leem pastas pelo caminho (`100-arquitetura`, `98-tokens`, os que importam módulos no Node) mudam
   de caminho. A regra de cada um não muda.
5. **Navegadores:** import maps funcionam no Chrome e no WebView do Android desde 2021 (Chrome 89) e no Safari desde 16.4.
6. O V1 (`dist/` idêntico) deixa de servir de prova, porque os caminhos mudam de propósito. A prova passa a ser: os testes
   dos 3 apps, o V4 (todo import resolve) e você abrir os 3 apps.

Recomendo fazer a Parte A num passo próprio, antes da renomeação, com os testes no fim. Se algo não fechar (por exemplo,
o WebView do Android), ela se desfaz sem misturar com a Parte B.

## Parte B. Mapa de renomeação

Regra: o nome diz o assunto e depois o papel, em minúsculas com hífen. Papéis com sufixo fixo: `-marcacao` (só devolve
HTML), `-estado`, `-lista`, `-cartao`, `-janela`, `-regras` (regra sem tela, em `nucleo/`). Exceções declaradas no
V6: `main.js`, `app.css`, `tokens-app.css`, `ds-ajustes-app.css`.

### Colisões dentro de um app montado

Hoje são 14 no EMILayout, 4 no EMIPhoto e 10 no EMIMap. Os caminhos são os de hoje.

| Pacote ou app | Hoje | Proposta | Motivo |
| --- | --- | --- | --- |
| nucleo | `util/complementos.js` | `complementos-pacote.js` | lê o .zip de complementos |
| plataforma | `persistencia/complementos.js` | `complementos-instalados.js` | guarda os complementos no navegador |
| modulos | `ui/complementos.js` | `complementos-aba.js` | aba Complementos das Configurações |
| nucleo | `util/zip.js` | `zip-leitor.js` | leitor ZIP genérico |
| nucleo | `vector/zip.js` | `kmz-leitor.js` | KML de dentro de um KMZ |
| photo | `nucleo/fotos/zip.js` | `fotos-zip.js` | fotos de um .zip |
| modulos | `ui/configuracoes/dialogo.js` | `configuracoes-janela.js` | monta o `<dialog>` das Configurações |
| modulos | `editores/temas/dialogo.js` | `editor-temas-marcacao.js` | só devolve o HTML da janela |
| layout | `editores/imagens/dialogo.js` | `imagens-encontradas-janela.js` | janela Imagens encontradas |
| modulos | `editores/temas/editor.js` e `editor.css` | `editor-temas.js` e `editor-temas.css` | |
| layout | `editores/modelos/editor.js` e `editor.css` | `editor-modelos.js` e `editor-modelos.css` | |
| modulos | `editores/temas/campos.js` | `editor-temas-campos.js` | campos por tipo de variável |
| layout | `camadas/campos.js` | `padrao-geometria-seletor.js` | seletor de padrão pelo tipo de geometria |
| modulos | `ui/configuracoes/lista.js` | `configuracoes-lista.js` | listas da janela de Configurações |
| layout | `editores/modelos/lista.js` | `blocos-lista.js` | lista de blocos do editor de modelos |
| map | `pesquisa/lista.js` | `pesquisa-resultados.js` | resultados abaixo da barra de pesquisa |
| modulos | `editores/configuracoes/edicao.js` | `configuracoes-edicao.js` | item aberto no formulário |
| map | `edicao/edicao.js` | `edicao-camada.js` | edição de uma camada no mapa |
| layout, photo, map | `nucleo/estado.js` | `aplicativo-estado.js` | estado e barramento do app |
| layout | `editores/modelos/estado.js` | `editor-modelos-estado.js` | estado do editor |
| layout | `ui/estado.js` | `tela-estado.js` | estado da tela derivado do documento |
| layout | `camadas/card.js` | `camadas-cartao.js` | card 1 |
| layout | `imagens/card.js` | `imagens-cartao.js` | card 4 |
| layout | `notas/card.js` | `notas-cartao.js` | card 10 |
| layout | `report/dados.js` | `dados-cartao.js` | cartão Dados |
| layout | `nucleo/util/dados.js` | `dados-blocos.js` | lista que compõe os blocos Dados, Caracterização e CAR |
| layout | `nucleo/geopdf/dados.js` | `geopdf-dados.js` | plano de georreferenciamento gravado no PDF |
| layout | `nucleo/geopdf/registro.js` | `geopdf-marcas.js` | marcas de registro e de dados |
| layout | `nucleo/blocos/registro.js` | `blocos-registro.js` | desenho de cada tipo de bloco |
| layout | `persistencia/definicoes.js` | `definicoes-arquivo.js` | validação do arquivo de definições |
| layout | `ui/definicoes.js` | `definicoes-tela.js` | do arquivo para o estado e os campos |
| layout | `logotipos/gallery.js` (modulos) e `norte/gallery.js` | `logotipos-galeria.js` e `norte-galeria.js` | traduzidos porque já são mexidos |
| layout | `nucleo/camadas/ordem.js` | `camadas-ordem.js` | ordem das camadas |
| layout | `nucleo/layout/ordem.js` | `modelo-chaves-ordem.js` | ordem das chaves de um modelo |
| photo | `nucleo/geo/format.js` (nucleo) | `coordenadas-formato.js` | coordenadas no padrão brasileiro |
| photo | `nucleo/util/format.js` | `cor-formato.js` | cor hex para rgba |
| map | `nucleo/camadas.js` e `camadas/camadas.js` | `camadas-regras.js` e `camadas-cartao.js` | regras × card 1 |
| map | `nucleo/exportar.js` e `exportar/exportar.js` | `exportar-regras.js` e `exportar-botao.js` | formatos × botão do rodapé |
| map | `nucleo/pesquisa.js` e `pesquisa/pesquisa.js` | `pesquisa-regras.js` e `pesquisa-barra.js` | |
| map | `nucleo/rota.js` e `pesquisa/rota.js` | `rota-regras.js` e `rota-modo.js` | |
| map | `nucleo/rotulos.js` e `rotulos/rotulos.js` | `rotulos-opcoes.js` e `rotulos-botoes.js` | |

### Nomes que enganam (sem colisão)

| App | Hoje | Proposta | Motivo |
| --- | --- | --- | --- |
| layout, photo, map | `ui/configuracoes/html.js` | `configuracoes-abas.js` | descrição das abas de cada app |
| layout, photo, map | `ui/configuracoes/app.js` | `configuracoes-composicao.js` | cada app monta a janela comum com as próprias abas |

### Como será aplicado

Um script lê esta tabela e faz o `git mv`, reescreve os imports, os `<script>` e `<link>` dos `app.html`, as referências
nos specs e na documentação. Um commit por pacote ou app. Depois entra o V6 (nenhum nome repetido no app montado), com a
lista de exceções. Antes de rodar, o script passa por `/code-review`.

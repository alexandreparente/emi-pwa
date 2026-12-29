# EMILayout

Aplicativo web instalável (PWA, JavaScript puro em módulos ES, sem build) que gera layouts cartográficos A3/A4 a partir de feições KML/GeoJSON/GPKG: grade UTM, escala predefinida, tabela perimétrica, imagens STAC/XYZ, exportação PDF/GeoPDF. Interface no padrão Gov.br Design System. Versão atual: **0.3.3**.

Família de aplicativos: o EMILayout e o EMIPhoto devem manter o mesmo padrão de UX (por exemplo, título e subtítulo em um único campo multilinha).

## Como executar

1. Na raiz do monorepo, `npm run servir` (monta e serve `dist/` em http://localhost:8000).
2. Abrir `http://localhost:8000/emilayout/app.html` no Chrome ou no Edge (o ícone de instalação da barra de endereço o instala como aplicativo).

Publicado, é o mesmo `app.html` no GitHub Pages. Mapas base e servidores STAC precisam permitir acesso entre sites (CORS).

## Estrutura de pastas

| Pasta | Conteúdo |
|---|---|
| `app.html` | Única página: barra lateral (cards), área de prévia e diálogos. |
| `manifest.webmanifest`, `sw.js` | Manifesto do aplicativo (nome, ícones, versão) e service worker (cache para abrir sem internet). |
| `js/` | Código, em `nucleo/`, `oficiais/`, `persistencia/`, `editores/` e a aplicação (ver abaixo). |
| `css/` | Estilos da interface (`tokens` — a camada `--ui-*` —, `base`, `sidebar`, `settings`…; `ds-ajustes` — seletores `.br-*` sobre o DS; o CSS de cada editor fica junto dele, em `js/editores/*/editor.css`) e da página impressa (`report.css`). |
| `componentes/govbr-ds-mod/` | Componentes reutilizáveis adaptados ao Gov.br DS: `combobox`, `cor`, `datetimepicker`, `icone`, `lista-itens`, `numero`, `select`, `toast`, `tooltip`, `upload`. Cada um tem seu `.js` e `.css`; os estilos do `br-select` valem em qualquer contêiner (não escopar por `.sidebar` ou por diálogo). **Antes de criar um componente novo, procure aqui.** |
| `itens/` | Dados em JSON/CSS: `modelos`, `temas`, `legendas`, `escalas`, `dados`, `fontes`, `logotipos`, `nortes`, `timbres`, `equipe`, `stac`, `rampas` (rampas de cores dos índices), `provedores`. |
| `vendor/` | Bibliotecas de terceiros (govbr-ds, geotiff, jsts, pdf-lib, proj4, topojson-client, ícones Font Awesome, municípios IBGE). Não editar. |
| `tests/` | Testes de regressão (Playwright). Não vão ao site publicado. |

### Pastas em `js/`

- **`nucleo/`** — código sem interface própria, reutilizável: `util` (`dom.js` — `byId`, `criar`, `baixarArquivo`; `texto.js` — `esc`, `n3`, `semAcento`; `numeros.js`, `data.js`, `json.js`… use-os em vez de redefinir helpers locais), `geo`, `vector`, `raster`, `stac`, `layout` (modelo, validação, geometria dos blocos), `blocos` (esquema e renderizadores), `render` (páginas `.rpage`, SVG do mapa), `geopdf`, `camadas` (modelo de estilo e catálogo de camadas) e `tema` (variáveis `--rp-*` e validação do CSS de tema).
- **`oficiais/`** — carregam e validam os dados de `itens/` (JSON/CSS): `escalas-graficas`, `escalas-numericas`, `logotipos`, `nortes`, `provedores`, `temas`. Só leem; não gravam.
- **`persistencia/`** — o que o usuário guarda no navegador (IndexedDB, por `armazenamento.js`): `itens-usuario.js` (itens do usuário, com validação e limites), `padroes.js` (estrelas), `preferencias.js`, `definicoes.js` (validação do arquivo de definições).
- **`editores/`** — ferramentas independentes: `modelos/` (editor de layout por blocos), `temas/` (editor de temas) e `imagens/` (janela Imagens encontradas: miniaturas, recursos e composições de uma busca STAC; o download e a lista do card chegam por parâmetro). Cada uma tem seu CSS, recebe tudo por callbacks (`initEditor…(opções)`), monta a janela em JS e usa só componentes do DS. Só importam de `nucleo/`, de `componentes/` e da própria pasta.
- **Aplicação** (cards e telas, seções da barra lateral): `camadas` (card e carga das camadas), `imagens`, `notas`, `report` (Dados, Fontes, Responsáveis, Timbre, Equipe, itens automáticos, localização), `modelos` (seletor), `logo`, `norte`, `ui` (diálogos, zoom, ajuda, estado, definições, aparência; `ui/configuracoes/` divide as Configurações em `dialogo.js`, `formularios.js`, `lista.js` e `base.js`) e `main.js` (estado `st`, `render`, impressão e `init`: cria os módulos e liga os eventos). Os módulos recebem `st` e `agendar` por parâmetro; os cards criados depois chegam por funções, para não haver importação circular.

### Onde mudar o quê (CSS)

| Quero mudar… | Mexa em |
|---|---|
| Cores, espaços, fontes, raios e sombras da interface | `css/tokens.css` (tokens `--ui-*`, que apontam para o Gov.br DS) |
| O visual do papel impresso | o tema (`itens/temas/`, variáveis `--rp-*`) ou o editor de temas; `css/report.css` só usa `--rp-*` |
| Ajuste sobre um componente do DS (`.br-*`) | `css/ds-ajustes.css` (ou o CSS do próprio componente em `componentes/`) |
| Um componente reutilizável | a pasta dele em `componentes/govbr-ds-mod/` |
| Um editor | `js/editores/<editor>/editor-<editor>.css` |
| A versão do Gov.br DS | conferir os apontamentos de `css/tokens.css` e as classes `.br-*` de `ds-ajustes.css` e `componentes/` |

Regras (o teste `13-tokens` falha se forem quebradas): CSS da interface não usa cor hex nem `rgb()` literal, nem token do DS direto (`--gray-*`, `--spacing-scale-*`…): só `--ui-*`; sem `px` onde há token (`padding`/`margin`/`gap`, `font-size`, `border-radius`); papel (`--rp-*`) e interface (`--ui-*`) não se misturam; seletores `.br-*` só em `componentes/`, `css/ds-ajustes.css` e nos editores. Podem ficar em `px`: bordas de 1 px e tamanhos fixos (ícones, alças, miniaturas). O JS só põe `style` para geometria calculada (posição e tamanho no canvas do editor e no papel, em mm ou px) — aparência (cor, fonte) é sempre classe. Redefinir um token do DS dentro de um contexto (como `.sidebar` faz com `--font-size-scale-up-01`) exige redefinir também o `--ui-*` correspondente, porque `tokens.css` resolve no `:root`. Se um dia houver modo escuro, bastará um segundo conjunto de valores em `tokens.css`.

### Falhas e decisões de projeto
- **Falhas**: itens oficiais do aplicativo e dados salvos do usuário que não carregam → valem os padrões e um aviso (toast) informa o motivo; arquivos do usuário inválidos → mensagem no ponto da ação (aviso da camada, do formulário ou do diálogo). Nenhuma leitura falha em silêncio; os `catch` que só devolvem `false`/`null` são validações.
- **`window.__emilayout`**: gancho de teste mantido de propósito (os specs de `tests/` leem e comandam `st` por ele).
- **Malha do IBGE** (`itens/malha-ibge/`, gerada por `scripts/dividir-malha.mjs` da fonte em `vendor/ibge/`, que não vai ao app): já quantizada (≈ 5 m), dividida por estado e carregada só quando o layout precisa: os estados e só as UFs que aparecem no mapa. Simplificá-la mais pouparia pouco e pioraria a localização perto das divisas; mantida como está.

### Regra de dependência

```
nucleo ← oficiais / persistencia ← cards / ui ← main
editores → nucleo + componentes   (nunca a aplicação)
```

`nucleo/`, `oficiais/` e `persistencia/` **não** importam de `ui/`, `main.js`, `editores/` nem dos cards; `editores/` só importam de `nucleo/`, de `componentes/` e da própria pasta. O teste `08-arquitetura` verifica isso e falha em qualquer violação.

## Fluxo de dados

1. O estado vive em um objeto único `st` (criado em `js/main.js`). Cards e diálogos alteram `st` e chamam `agendar()` (debounce de 60 ms).
2. `render()` chama `buildPages` (`js/nucleo/render/page-dom.js`), que percorre os blocos do modelo (`st.modelo.blocos`) e, para cada um, chama o renderizador registrado em `js/nucleo/blocos/render-*.js` (`registrarRender(tipo, (bloco, ctx) => html)`). O resultado vira HTML em `#report-pages`.
3. A aparência vem do tema: `.rpage[data-theme="id"]` define variáveis `--rp-*` (arquivos em `itens/temas/`, campos do editor em `js/nucleo/tema/campos-tema.js` (variáveis, abas e obrigatórias), motor e editor compartilhados com o EMIPhoto); `css/report.css` usa só essas variáveis.
4. As medidas de modelo e blocos são em **mm**; a impressão usa `@page` com o tamanho do modelo.
5. **Camadas fixas** (`nucleo/camadas/camadas-ordem.js`): Centróide, Vértices e Limites municipais (IBGE) existem em todo layout, aparecem na tabela do card 1 com cadeado (não se excluem) e entram na ordem única `st.ordem` junto das camadas de arquivo; mapa e legenda seguem `doc.ordem`. Têm o mesmo modelo de estilo das camadas de arquivo (`estilo-fixas.js`, valores iguais aos modelos "Centróide", "Vértices" e "Limites municipais" de `itens/legendas`) e abrem a MESMA janela "Editar camada" (`camadas/camadas-cartao.js`): Limites municipais com a janela de polígono, Centróide e Vértices com a de ponto, e a área, os vértices e a contagem de pontos inativos. Pontos têm padrão (inclui "círculo com ponto"), tamanho, cor e largura do traço e cor do preenchimento. Na legenda polígono é sempre o retângulo. O estilo editado fica em `st.estiloFixas` (só as camadas alteradas) e vai nas definições. Os limites municipais vêm de `report/municipios-mapa.js` (malha carregada sob demanda, recortada ao enquadramento) e se ocultam pelo botão de olho da linha (ícones eye e eye-slash).
6. **Geometria dos polígonos** (`nucleo/geo/geometria.js`): feita com o JSTS (`vendor/jsts`, porte do JTS/GEOS) sobre coordenadas em Albers de área igual do Brasil/IBGE (via proj4), no lugar de funções próprias. A área total é a SOMA das áreas das feições (a sobreposição conta mais de uma vez). O "centróide" do layout é o PONTO NA SUPERFÍCIE das feições (dentro da área; o nome continua Centróide). Não há verificação espacial entre feições (união, sobreposição, polígonos minúsculos, pontos em comum): custa caro em camadas grandes e não é do escopo da extensão. Ao carregar um arquivo (e ao reabrir definições) cada feição passa pela validação (`validarFeicoes`): coordenadas dentro dos limites geográficos e, para polígonos e linhas, o teste de validade do JSTS (mesmo do GEOS/QGIS/GDAL; no ponto o teste é só a coordenada, feito direto). Se alguma for inválida (contorno que se cruza, furo fora do contorno, linha com um só ponto distinto, ponto fora dos limites etc.), a camada NÃO é carregada e o aviso diz o tipo e o número da feição, o motivo e o local. `nucleo/camadas/avisos.js` também avisa, abaixo da tabela do card 1, que a camada tem mais de uma feição. As bibliotecas vêm de `globalThis` (scripts em `app.html`).
7. O arquivo de definições (`js/ui/settings-file.js`) grava o necessário para refazer o layout; o objeto `window.__emilayout` expõe `st`, `render`, `carregarArquivos`, `aplicarModelo` e `camadas` como gancho de teste.

## Como estender

**Novo bloco** — (1) declare o tipo e o esquema de propriedades em `js/nucleo/blocos/tipos.js` (`tipo`: `num`, `sel`, `bool` ou `texto`, com `min`/`max`/`passo`); (2) registre o renderizador com `registrarRender` em `js/nucleo/blocos/render-*.js`; (3) use o bloco em um modelo em `itens/modelos/`.

**Novo modelo** — copie `itens/modelos/_modelo.json`, ajuste `id`, `nome`, `pagina`, `textos` (o `titulo` aceita várias linhas: a 1ª é o título, as demais são subtítulos), `blocos` e registre `{ id, arquivo }` em `itens/modelos/modelos.json`. Também é possível criar modelos pelo editor (Configurações › Modelos).

**Novo tema** — copie `itens/temas/_tema.css` (documenta todas as variáveis `--rp-*`), use o seletor `.rpage[data-theme="id"]` e registre em `itens/temas/temas.json`. Temas do usuário são criados em Configurações › Temas.

**Novo componente de interface** — (antes, procure em `componentes/govbr-ds-mod/`; o DS não tem seletor de cor, por isso existe o `cor`) crie `componentes/govbr-ds-mod/<nome>/` com `.js` e `.css`, partindo do componente do Gov.br DS equivalente; ícones são SVGs do Font Awesome aplicados por máscara (`.icone .icone-<nome>`, ver `componentes/govbr-ds-mod/icone`).

## Convenções

- Interface e comentários em português; no texto da interface, referir-se aos cards como "seção <nome>" (nunca "card N").
- Aplicativo em desenvolvimento sem usuários: não manter código de compatibilidade com versões anteriores.
- Reutilizar componentes de `componentes/`; não criar variantes locais.
- Sem fator global de escala de fonte; usar os tokens do DS.

## Testes

Playwright com Chromium; o runner sobe um servidor estático próprio (porta livre), então não há dependência de Python nem de rede.

```bash
cd tests
npm install            # instala o playwright (uma vez); ou use NODE_PATH global
npx playwright install chromium   # se o navegador ainda não estiver instalado
npm test               # todos os specs
node run.js legenda    # só os specs cujo arquivo contém "legenda"
```

| Spec | Cobre |
|---|---|
| `01-modelos` | catálogo sem avisos; todos os modelos de `modelos.json` renderizam sem estouro de bloco |
| `02-titulo` | campo único de título (1ª linha h1, demais h2), paddings do tema, ausência de `subtitulo` |
| `03-definicoes` | arquivo de definições (coletar/validar) e ida e volta do título multilinha |
| `04-temas-sei` | temas SEI: título sem linha inferior; timbre em negrito/caixa alta |
| `05-legenda` | opção "Exibir na legenda" e espaçamento entre itens |
| `06-editar-camada` | diálogo "Editar camada": alinhamento, não fechar ao editar número, largura do traço |
| `07-componentes` | campo numérico, tooltip, select do DS |
| `14-camadas-fixas` | Centróide, Vértices e divisão municipal (IBGE) na tabela de camadas: cadeado, ordem na legenda/mapa, ocultar a malha, editar estilo e nome na legenda, definições |
| `15-geometria` | JSTS + Albers: área somada das feições (conferida contra o proj4), ponto na superfície em polígono em C e os avisos da camada |
| `13-tokens` | CSS só com tokens `--ui-*`, papel e interface separados, `.br-*` isolado |
| `12-itens` | logotipos e setas de norte entregam seus SVGs |
| `08-arquitetura` | dependências entre pastas (núcleo, oficiais, persistência, editores) |
| `09-imports` | todo `import` aponta para arquivo e export existentes (pega erros em módulos carregados só sob demanda) |
| `10-dialogos` | Configurações (todas as abas) e editor de modelos abrem sem erros; versão exibida vem do `manifest.webmanifest` |
| `11-editores` | editores de modelos e de temas só com componentes do DS (sem `<select>` nativo) e fluxo criar → salvar → editar tema |

Fixtures em `tests/fixtures/`. Ao corrigir um bug ou criar uma funcionalidade, acrescente uma asserção ao spec correspondente (ou um novo `NN-nome.js` exportando `{ nome, run(ctx) }`).

**Não coberto automaticamente** (exige verificação manual): comportamento real dos tiles OSM no navegador, instalação e uso sem internet, GeoPDF em QGIS/Acrobat/Avenza, GPKG gerado pelo QGIS e arrastar arquivos do explorador do sistema.

## Versionamento

A versão vem de `manifest.webmanifest`; `app.html` (título, marca e ajuda) a lê em tempo de execução. Ao mudar de versão, atualize só o `manifest.webmanifest`.

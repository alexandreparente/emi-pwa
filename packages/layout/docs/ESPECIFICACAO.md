# EMILayout — Especificação

Versão da especificação: 1.0 · Produto: EMILayout 0.3.3 · Escopo: o aplicativo EMILayout (a EMIPhoto, da mesma família, tem especificação própria).

Este documento descreve **o que** o produto deve fazer e **como saber que está pronto**; o **como** está no `README.md` (estrutura, fluxo de dados, como estender). Em caso de divergência, vale a especificação: ou o código é corrigido, ou a especificação é alterada de forma explícita (ver seção 14).

## Como ler

- Cada funcionalidade (F01…F12) tem as mesmas seções: **Objetivo**, **Comportamento esperado**, **Critérios de aceite**, **Casos de borda**, **Restrições** e **Fora de escopo**.
- Identificadores estáveis, para citar em testes, tarefas e revisões: `F03-CA02` = critério de aceite 2 da funcionalidade 3; `F03-CB01` = caso de borda; `F03-RE01` = restrição; `F03-FE01` = fora de escopo; `F03-US01` = história de usuário.
- Em **Critérios de aceite**, o campo *Verificação* diz como conferir: `spec NN` (teste automático em `tests/specs/`), `manual` (checagem humana, ainda sem teste) ou `inspeção` (revisão do código ou do arquivo).
- Palavras: **deve** = obrigatório; **deveria** = recomendado, com exceção justificável; **pode** = opcional.

## Sumário

1. Visão geral, usuários e princípios
2. F01 — Dados vetoriais e lista de camadas
3. F02 — Camadas fixas (Centróide, Vértices, Limites municipais)
4. F03 — Estilo das camadas, modelos de camada e legenda
5. F04 — Geometria, medidas e enquadramento
6. F05 — Modelos de layout e blocos
7. F06 — Temas e aparência do papel
8. F07 — Imagens de fundo (STAC, XYZ, GeoTIFF)
9. F08 — Conteúdo do layout (cabeçalho, dados, fontes, notas, responsável, logotipo, norte, escala)
10. F09 — Localização regional e municipal
11. F10 — Saída: impressão/PDF e GeoPDF
12. F11 — Definições do layout e itens do usuário (Configurações)
13. F12 — Qualidade: arquitetura, interface e testes
14. Rastreabilidade, decisões e questões em aberto

---

## 1. Visão geral, usuários e princípios

### Objetivo
Permitir que técnicos gerem layouts cartográficos padronizados (A3/A4) a partir de feições KML/KMZ/GeoJSON/GPKG: mapa enquadrado em escala predefinida, grade UTM, tabela de vértices, legenda, imagens de satélite ou mapa base, dados do processo e responsável, prontos para impressão, PDF ou GeoPDF.

Problema que resolve: montar esse layout hoje é manual (editor gráfico, conferência de escala, cópia de coordenadas), lento e sujeito a erro.

### Usuários
| Perfil | Necessidade principal |
|---|---|
| **Analista/técnico** (usuário principal) | Gerar o layout correto de uma área em minutos, com a escala e a identidade visual do órgão. |
| **Gestor de padrões** (configura para a equipe) | Fixar modelos, temas, logotipos, legendas, fontes e escalas da instituição para que todos produzam o mesmo padrão. |
| **Destinatário** | Receber PDF (ou GeoPDF) legível, com área, coordenadas e fontes conferíveis. |

### Princípios de produto
- **P1 Padronização:** o aspecto do papel vem de modelo + tema + catálogos; o usuário personaliza dentro desse padrão.
- **P2 Transparência de cálculo:** números que aparecem no documento (área, coordenadas, escala) seguem regras documentadas aqui; quando há ambiguidade, o produto **avisa** em vez de decidir em silêncio.
- **P3 Sem perda silenciosa:** nenhuma leitura falha em silêncio; erros aparecem no ponto da ação.
- **P4 Consistência visual:** EMILayout e EMIPhoto mantêm o mesmo padrão de UX (Gov.br Design System, mesmos componentes e convenções).

### Glossário
**Camada** = arquivo vetorial carregado. 
**Feição** = polígono, linha ou ponto.
**Camada principal** = a que enquadra o layout.
**Camada fixa** = gerada pelo aplicativo em todo layout.
**Modelo** = definição do layout (página e blocos).
**Bloco** = caixa do layout (mapa, legenda, dados…).
**Tema** = aparência do papel (variáveis `--rp-*`).
**Moldura** = área do mapa no papel.

### Restrições globais (valem para todas as funcionalidades)
- **G-RE01 Plataforma:** Chrome 120 ou superior, Manifest V3, JavaScript em módulos ES, sem etapa de build.
- **G-RE02 Privacidade:** nenhum dado do usuário (arquivos, definições, textos) sai da máquina. O aplicativo só acessa a rede para baixar os próprios arquivos e para os servidores de mapa base e STAC que usa (os do catálogo e os que o usuário cadastra), e esses servidores precisam permitir acesso entre sites (CORS).
- **G-RE03 Idioma:** interface e mensagens em português do Brasil.
- **G-RE04 Design system:** componentes do Gov.br DS e de `componentes/govbr-ds-mod/`; estilos da interface só com tokens `--ui-*` (teste `spec 13`).
- **G-RE05 Dependência entre camadas de código:** `nucleo ← oficiais/persistencia ← cards/ui ← main`; `editores → nucleo + componentes` (teste `spec 08`).
- **G-RE06 Bibliotecas de terceiros** ficam em `vendor/` sem alteração (govbr-ds, geotiff, jsts, pdf-lib, proj4, topojson-client, ícones, malha IBGE).
- **G-RE07 Sem compatibilidade retroativa:** o aplicativo está em desenvolvimento sem usuários em produção; não manter código para versões antigas do formato de definições.

---

## 2. F01 — Dados vetoriais e lista de camadas

### Objetivo
Carregar a(s) área(s) de interesse e organizá-las em camadas, de forma que o layout seja enquadrado pela principal e o usuário controle a ordem de desenho, a legenda e as medidas, **recusando dados inválidos antes que gerem um layout errado**. Para o analista que recebe arquivos de várias origens (KML do Google Earth, GeoJSON, GPKG do QGIS).

### Comportamento esperado
- **F01-US01** Como analista, carrego um ou mais arquivos e cada um vira uma camada na tabela da seção "1. Dados Vetoriais".
- **F01-US02** Como analista, a primeira camada inserida é a **principal** (estrela amarela); posso escolher outra pela estrela cinza.
- **F01-US03** Como analista, reordeno as camadas com as setas; a ordem é a de sobreposição no mapa e na legenda.
- **F01-US04** Como analista, edito, excluo ou limpo camadas; ao mudar a principal, o enquadramento e a escala se recalculam.
- **F01-US05** Como analista, sou avisado quando a camada tem mais de uma feição ou quando o arquivo tem geometria inválida.

Fluxo principal: escolher arquivo(s) → leitura (KML, KMZ, GeoJSON/JSON, GPKG) → validação de cada feição → camada criada com estilo padrão (ou modelo de camada que combine pelo nome) → tabela atualizada → layout recalculado.

Regras:
1. Formatos aceitos: `.kml`, `.kmz`, `.geojson`, `.json`, `.gpkg`. Qualquer outro gera mensagem "Formato não suportado".
2. Cada feição é normalizada em `poly` (anéis em [lat, lon]), `line` ou `point`.
3. **Validação ao carregar:** coordenadas numéricas dentro de latitude ±90 e longitude ±180; polígonos e linhas passam pelo teste de validade do JSTS (`IsValidOp`, o mesmo do GEOS/QGIS/GDAL). Se **qualquer** feição for inválida, a **camada inteira não é carregada** e o aviso informa o tipo e o número da feição, o motivo e o local aproximado.
4. **Aviso de mais de uma feição:** camadas com 2 ou mais feições exibem, abaixo da tabela, "tem N feições". Se houver 2 ou mais polígonos, o aviso acrescenta que a área é a soma, sem dissolver.
5. A camada principal define zona UTM, enquadramento, escala, tabela de vértices principal e o "centróide" (F02, F04).
6. O tipo de uma camada é polígono se houver algum polígono; senão linha; senão ponto.

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F01-CA01 | Carregar `area.kml` cria exatamente uma camada principal e nenhum aviso. | spec 15 |
| F01-CA02 | Carregar arquivo com 4 feições mostra o aviso "tem 4 feições" e nenhum outro aviso. | spec 15 |
| F01-CA03 | Arquivo com polígono de contorno cruzado **não** cria camada e mostra "geometria inválida: polígono 2: o contorno cruza a si mesmo (perto de …). A camada não foi carregada." | spec 15 |
| F01-CA04 | Arquivo com ponto de latitude 95 ou linha com pontos todos iguais **não** carrega e informa o tipo e o número da feição. | spec 15 |
| F01-CA05 | Arquivo válido só de linha e ponto carrega normalmente. | spec 15 |
| F01-CA06 | Subir/descer qualquer camada (de arquivo ou fixa) muda a ordem de desenho e a ordem da legenda. | spec 14 |
| F01-CA07 | Remover a camada de arquivo deixa só as camadas fixas na tabela e o card volta ao estado "Nenhuma camada". | spec 14 |
| F01-CA08 | KMZ, GeoJSON e GPKG de exemplo carregam e geram feições. | manual (a automatizar) |
| F01-CA09 | Ao reabrir definições, camada inválida não é restaurada e aparece "Não foi possível reler …". | inspeção |

### Casos de borda
- **F01-CB01** Arquivo sem pontos/linhas/polígonos: erro "não tem pontos, linhas ou polígonos".
- **F01-CB02** KMZ sem `.kml` interno, ZIP corrompido ou compressão não suportada: erro específico por arquivo; os demais arquivos selecionados continuam sendo lidos.
- **F01-CB03** GPKG sem tabela de geometrias, com geometria curva, com SRS que o proj4 não resolve ou com datum sem transformação conhecida: erro explicando o motivo.
- **F01-CB04** Vários arquivos selecionados de uma vez, com um inválido: os válidos entram; o inválido gera erro individual.
- **F01-CB05** Anel de polígono com poucos pontos distintos, polígono com furo fora do contorno, furos que se cruzam: recusados (F01-CA03).
- **F01-CB06** MultiGeometry/MultiPolygon: cada parte vira uma feição (a contagem do aviso conta as partes).
- **F01-CB07** Camada principal sem feições: aviso "exclua-a"; sem camada principal não há layout.
- **F01-CB08** Coordenadas em ordem trocada (lat/lon) ou fora de faixa: recusadas pela validação de limites.
- **F01-CB09** Camadas com muitos pontos (milhares): validação de ponto é direta, sem objeto JSTS por ponto. *Desempenho a medir (questão Q01).*

### Restrições
- **F01-RE01** A leitura é local (File API); nenhum conteúdo do arquivo é enviado à rede.
- **F01-RE02** A validação usa JSTS sobre coordenadas projetadas em Albers (Brasil/IBGE) via proj4.
- **F01-RE03** Os arquivos são guardados em texto nas definições salvas (F11).
- **F01-RE04** Mensagens de erro são em português e indicam o arquivo.

### Fora de escopo
- **F01-FE01** Reparar geometria automaticamente (`buffer(0)` ou similar).
- **F01-FE02** Verificações espaciais entre feições: sobreposição, polígonos minúsculos, pontos em comum, dissolução (custam caro em camadas grandes e não são do escopo da extensão).
- **F01-FE03** Editar geometria, reprojetar camadas ou ler Shapefile, DXF e outros formatos.
- **F01-FE04** Estilo por feição (o estilo vale para a camada inteira).

---

## 3. F02 — Camadas fixas (Centróide, Vértices, Limites municipais)

### Objetivo
Algumas camadas existem em todo layout e são geradas pelo aplicativo. Expô-las na lista permite que o usuário **controle a ordem delas na legenda e no mapa** e ajuste seu estilo, sem poder excluí-las.

### Comportamento esperado
- **F02-US01** Como analista, vejo na tabela da seção 1, junto das camadas de arquivo, as linhas **Centróide**, **Vértices** e **Limites municipais**, cada uma com ícone de cadeado.
- **F02-US02** Como analista, subo/desço qualquer camada, fixa ou não, e a legenda e o mapa seguem essa ordem.
- **F02-US03** Como analista, edito o estilo e o nome na legenda de uma camada fixa na **mesma janela "Editar camada"** das demais, com os campos que não se aplicam inativos.
- **F02-US04** Como analista, oculto os Limites municipais do mapa e da legenda pelo botão de olho (ícones `eye`/`eye-slash`).

Regras:
1. As camadas fixas não podem ser excluídas; o botão de excluir não existe nas suas linhas.
2. **Centróide** é do tipo ponto; mostra o **ponto na superfície** (sempre dentro da área) da camada principal; o nome continua "Centróide". Só existe quando a principal é de polígonos; caso contrário não é desenhada nem listada na legenda.
3. **Vértices** é do tipo ponto; desenha os vértices numerados das camadas com tabela de vértices; só entra na legenda se alguma camada gera a tabela.
4. **Limites municipais** é do tipo polígono; usa a malha municipal do IBGE embarcada, recortada ao enquadramento do mapa; entra na legenda quando visível e carregada. Nome padrão: "Limites municipais".
5. Janela de edição = a da camada de arquivo do mesmo tipo: Limites municipais com a de polígono (Modelo, Nome, Padrão do traço, Cor do traço, Largura, Cor e Transparência do preenchimento, Exibir na legenda; "Calcular a área" e "Gerar a tabela de vértices" **inativos**); Centróide e Vértices com a de ponto (Modelo, Nome, Padrão do ponto — inclui "círculo com ponto" —, Tamanho, Cor do traço, Largura, Cor do preenchimento, Exibir na legenda; "Contar os pontos" e "Gerar a tabela com a coordenada de cada ponto" **inativos**).
6. Há modelos de camada de catálogo "Centróide", "Vértices" e "Limites municipais", cujos valores são o padrão das camadas fixas.
7. Na legenda, polígonos são sempre o retângulo padrão (variam só cor e traço); pontos usam o padrão de ponto escolhido.
8. Só o que o usuário alterou é gravado nas definições (`estiloFixas`); o restante segue o padrão.

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F02-CA01 | Com uma camada carregada, a tabela mostra 3 linhas fixas com cadeado, sem botão de excluir e com botão de editar. | spec 14 |
| F02-CA02 | Subir "Vértices" acima de "Centróide" inverte a ordem na legenda e na tabela. | spec 14 |
| F02-CA03 | Editar Centróide (nome, tamanho 2,2, cor azul) reflete na legenda e no mapa (círculo de raio 2,2 com traço azul). | spec 14 |
| F02-CA04 | A janela das fixas tem título "Editar camada"; campos de área/vértices (ou contagem/tabela) ficam inativos e os demais ativos. | spec 14 |
| F02-CA05 | Limites municipais abre a janela de polígono (inclui Transparência) e **não** mostra Tamanho. | spec 14 |
| F02-CA06 | Na legenda, Limites municipais é um retângulo. | spec 14 |
| F02-CA07 | O botão de olho oculta/mostra os limites no mapa e na legenda e a escolha vai nas definições. | spec 14 |
| F02-CA08 | `limparEstilos` descarta campos inválidos e camadas iguais ao padrão. | spec 14 |
| F02-CA09 | Abrir a janela de uma camada de arquivo depois de uma fixa reabilita todos os campos. | spec 14 |
| F02-CA10 | O "centróide" de um polígono em "C" fica dentro da área. | spec 15 |

### Casos de borda
- **F02-CB01** Sem camada de arquivo, a tabela mostra "Nenhuma camada carregada" (as fixas só existem com camadas).
- **F02-CB02** Principal de linha/ponto: Centróide fica fora do mapa e da legenda; a janela dele continua editável.
- **F02-CB03** Malha IBGE indisponível ou zona UTM diferente da do enquadramento: a linha mostra "malha indisponível (motivo)" e nada é desenhado; o layout não quebra.
- **F02-CB04** Mudança rápida de enquadramento enquanto a malha é recortada: só o último pedido vale (proteção contra resultado atrasado).
- **F02-CB05** Camada fixa com nome vazio ao salvar: erro "Informe o nome da camada" e a janela não fecha.
- **F02-CB06** Limites municipais fora do Brasil ou sem município no quadro: nada é desenhado e a legenda omite o item.
- **F02-CB07** Definição salva com formato de estilo inválido: valores inválidos voltam ao padrão.
- **F02-CB08** Ponto na superfície de várias feições que se sobrepõem: o ponto cai dentro de alguma delas.

### Restrições
- **F02-RE01** A malha IBGE (4 MB, quantizada em ≈5 m) é carregada sob demanda e só quando o layout precisa.
- **F02-RE02** O recorte usa o enquadramento unido de todas as molduras com folga de 5% e simplificação proporcional à escala.
- **F02-RE03** Estilo e símbolo vêm do mesmo módulo das camadas de arquivo, para que mapa, legenda e tabela sejam idênticos.
- **F02-RE04** O ícone de cadeado e os botões usam a cor primária da tabela; apenas tokens `--ui-*`.

### Fora de escopo
- **F02-FE01** Excluir, renomear a identidade (id) ou criar novas camadas fixas.
- **F02-FE02** Outras divisões territoriais (UF, bioma, unidades de conservação) como camada fixa.
- **F02-FE03** Atualizar a malha municipal pela rede.
- **F02-FE04** Mostrar rótulos de nome de município no mapa.

---

## 4. F03 — Estilo das camadas, modelos de camada e legenda

### Objetivo
Dar a cada camada um estilo coerente com a identidade do órgão e uma legenda fiel ao mapa, com modelos de camada reutilizáveis ("Área embargada", "Reserva legal"…).

### Comportamento esperado
- **F03-US01** Como analista, edito uma camada (nome, padrão do traço/ponto, cor, largura, preenchimento, transparência, tamanho do ponto, exibir na legenda, calcular área, gerar tabela).
- **F03-US02** Como analista, aplico um **modelo de camada** e os campos são preenchidos; ao alterar um campo, a camada passa a "Personalizado".
- **F03-US03** Como gestor, cadastro modelos de camada em Configurações > Legenda (tipo polígono, linha ou ponto), inclusive com tamanho, largura e preenchimento para pontos.
- **F03-US04** Como analista, controlo se cada camada aparece na legenda.

Regras:
1. Polígonos: padrões "polígono preenchido (contorno contínuo/tracejado)" e "somente contorno (contínuo, tracejado, pontilhado, traço e ponto)".
2. Linhas: contínua, tracejada, pontilhada, traço e ponto.
3. Pontos: círculo, círculo com ponto, quadrado, triângulo, losango, cruz, estrela; **tamanho** (raio, 0,2 a 3 mm; padrão 1,1), **cor do traço** (contorno), **largura** (contorno; padrão 0,15 mm) e **cor do preenchimento** (vazia = a cor do traço). Ponto não tem transparência.
4. Largura do traço de linhas/polígonos: 0,05 a 5 mm; padrão 0,4 (principal) e 0,35 (demais). Transparência do preenchimento: 0 a 100%; padrão 84%.
5. A principal usa a cor de área do tema se nada foi escolhido; as demais recebem cores da paleta, sem repetir as já usadas.
6. Um modelo de camada cujo nome coincide com o do arquivo ou da pasta (Folder) é aplicado automaticamente.
7. A legenda lista, na ordem da tabela, cada camada com "Exibir na legenda" ligado, mais as fixas aplicáveis; colunas e espaçamento são propriedades do bloco legenda.
8. O mesmo estilo resolvido desenha o mapa, a legenda, a prévia da janela e a linha da tabela.

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F03-CA01 | Desmarcar "Exibir na legenda" remove a camada da legenda do layout. | spec 05 |
| F03-CA02 | O espaçamento entre itens da legenda segue a propriedade do bloco. | spec 05 |
| F03-CA03 | Na janela "Editar camada", Modelo, Nome e Padrão do traço têm a mesma largura; editar o campo numérico não fecha a janela. | spec 06 |
| F03-CA04 | Largura 1,5 mm salva na camada aparece no mapa (`stroke-width: 1.5px`). | spec 06 |
| F03-CA05 | Em camada de ponto aparecem Tamanho, Largura e Cor do preenchimento, e não aparece Transparência. | spec 14 |
| F03-CA06 | O seletor de padrão de ponto inclui "Círculo com ponto (centróide)". | spec 14 |
| F03-CA07 | Aplicar o modelo "Vértices" copia tamanho, largura, cor e preenchimento. | inspeção |
| F03-CA08 | O editor de modelos de Configurações > Legenda exibe tamanho/largura/preenchimento para o tipo ponto e os grava. | manual (a automatizar) |
| F03-CA09 | O catálogo de legendas não gera avisos ao carregar. | spec 01 |

### Casos de borda
- **F03-CB01** Cor inválida (não `#rrggbb`) em arquivo salvo ou modelo importado: ignorada; vale o padrão.
- **F03-CB02** Nome de camada vazio ao salvar: erro e a janela permanece aberta; nome com mais de 60 caracteres é truncado.
- **F03-CB03** Modelo de usuário com o mesmo nome de um oficial: o oficial vale (nome repetido, sem acento e sem diferença de caixa, vale o primeiro).
- **F03-CB04** Camada mista (polígono + ponto): usa o estilo de polígono para polígonos e o padrão de ponto para os pontos, com o tipo "polígono".
- **F03-CB05** Tamanho de ponto grande: no mapa vale o tamanho escolhido; na legenda o símbolo é reduzido para caber em 8×4 mm.
- **F03-CB06** Limite de itens do usuário atingido (100 legendas): mensagem "limite de N itens atingido".

### Restrições
- **F03-RE01** Limites de modelos do usuário: 100 itens; nome até 60 caracteres.
- **F03-RE02** Padrões de traço em múltiplos da largura (o aspecto não muda ao mudar a espessura).
- **F03-RE03** Os campos que não se aplicam a um tipo ficam ocultos (camada de arquivo) ou inativos (camada fixa), nunca removidos do layout da janela de camada fixa.

### Fora de escopo
- **F03-FE01** Estilo por feição, classificação por atributo, rótulos de atributos.
- **F03-FE02** Símbolos personalizados (SVG) para pontos.
- **F03-FE03** Gradientes e hachuras.

---

## 5. F04 — Geometria, medidas e enquadramento

### Objetivo
Produzir os números e o enquadramento que o documento afirma — área, coordenadas, escala, grade — com método explícito e reprodutível, para que o revisor possa confiar neles.

### Comportamento esperado
- **F04-US01** Como analista, a escala é automática: a maior escala da lista do modelo em que a(s) feição(ões) da principal cabem na moldura; posso fixar outra escala.
- **F04-US02** Como analista, a grade e as coordenadas são UTM SIRGAS 2000, na zona do centro geográfico da principal.
- **F04-US03** Como revisor, a área segue o método escolhido em Configurações > Cálculos (o mesmo cálculo do EMIMap), e a folha diz qual foi.

Regras:
1. **Zona/hemisfério:** pela média das coordenadas da camada principal.
2. **Área:** soma das áreas de cada polígono da principal, pelo método de Configurações > Cálculos (`#nucleo/geo/medicao.js`, a base única com o EMIMap). No padrão, calculadas pelo JSTS em **Albers de área igual** (paralelos −2° e −22°, origem −12°/−54°, falsa origem 5.000.000 / 10.000.000, GRS80), via proj4. Por ser equivalente, a área plana é a do elipsoide. **Sobreposição é contada em duplicidade; não há dissolução.** O aviso de F01 informa isso quando há mais de uma feição.
3. **Centroide:** a função de Configurações > Cálculos (ponto na superfície, o padrão, ou centro de massa). O ponto na superfície é calculado pelo JSTS (`getInteriorPoint`) sobre o conjunto de polígonos da principal, convertido para UTM; é o "centróide" exibido (F02) e usado nos itens automáticos de dados.
4. **Linhas/pontos:** a medida é o comprimento (pelo método de Cálculos; padrão, geodésico) ou a contagem de pontos; o "centróide" cai na média dos pontos.
5. **Enquadramento:** caixa da principal, centrada na moldura, com a margem definida no modelo; pontos muito próximos (ou um só) enquadram pelo menos 1.000 m.
6. **Escala:** escolhida entre as escalas permitidas (Configurações > Geral); se a feição não cabe nem na menor, o layout sinaliza estouro.
7. **Múltiplas molduras:** todas as molduras sem escala própria compartilham a escala global, calculada para a menor delas; molduras com escala fixa usam a sua.
8. **Intervalo da grade:** uma expressão só para qualquer escala 1:E, sem tabela e sem depender do tamanho do mapa: o menor valor de {1; 2; 2,5; 5} × 10^k metros tal que intervalo / E × 1000 ≥ `GRADE_MIN_MM` (40 mm entre as linhas no papel; `nucleo/geo/scale.js`). Ex.: 1:5000 → 200 m; 1:7500 → 500 m; 1:25000 → 1000 m. Um intervalo definido no modelo para a escala (`grade.intervalos`) tem prioridade.
9. **Tabela de vértices:** vértices numerados em sequência por camada com tabela ligada; coordenadas geográficas (no formato de Configurações > Unidades; inicial, graus, minutos e segundos) e UTM (sempre em metros, no fuso da carta).
10. **Unidades:** a área, o comprimento, o centroide e as casas decimais saem como em Configurações > Unidades, com os textos do EMIMap (`#nucleo/geo/textos.js`).
11. **Método na folha:** o bloco Dados cartográficos escreve o método da área e, se há linhas e ele não é o padrão, o do comprimento.

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F04-CA01 | A soma das áreas calculada pelo JSTS coincide com o cálculo independente (fórmula do laço em Albers via proj4) com diferença relativa < 1e-9. | spec 15 |
| F04-CA02 | O ponto na superfície de um polígono em "C" cai dentro do polígono. | spec 15 |
| F04-CA03 | Todos os modelos do catálogo renderizam sem bloco estourado com uma camada de exemplo. | spec 01 |
| F04-CA04 | A conversão geográfica ↔ Albers por proj4 reproduz a função própria anterior com diferença < 0,1 mm. | inspeção (verificado na migração) |
| F04-CA05 | Área de referência: uma ou duas áreas calculadas no QGIS/GDAL (elipsoidal) coincidem com a do aplicativo dentro de tolerância a definir. | **pendente** (Q02) |
| F04-CA06 | Fixar uma escala na lista a aplica a todos os mapas sem escala própria. | manual |
| F04-CA07 | O intervalo da grade é sempre redondo (1; 2; 2,5 ou 5 × 10^k m) e deixa pelo menos `GRADE_MIN_MM` entre as linhas no papel, em qualquer escala (1:7500 → 500 m). | spec 23 |
| F04-CA08 | Para a mesma feição e as mesmas opções, EMILayout e EMIMap dão valor e texto iguais. | testes/estaticos/calculo-unico.mjs |
| F04-CA09 | A linha do cálculo na folha acompanha o método e não estoura o bloco. | spec 34 |

### Casos de borda
- **F04-CB01** Camada na fronteira entre zonas UTM: usa a zona do centro; as feições do outro lado são projetadas na mesma zona (aceita distorção maior).
- **F04-CB02** Hemisfério sul/norte: falsa origem Norte 10.000.000 m no sul.
- **F04-CB03** Polígonos com furos: área do anel externo menos a dos furos.
- **F04-CB04** Feição fora do Brasil: a projeção Albers do Brasil continua definida, mas a área passa a ter a precisão da projeção equivalente fora de seu domínio ideal (ver Q03).
- **F04-CB05** Polígono com área zero (degenerado): recusado na validação (F01) antes do cálculo.
- **F04-CB06** Escala automática com lista de escalas vazia: erro claro; o layout não é gerado.
- **F04-CB07** Muitas feições na principal: a análise é calculada uma vez por lista de feições e guardada em cache.

### Restrições
- **F04-RE01** Cálculos 100% locais; bibliotecas lidas de `globalThis` (`jsts`, `proj4`).
- **F04-RE02** Elipsoide GRS80 (SIRGAS 2000, equivalente ao WGS84 para a finalidade).
- **F04-RE03** Resultados reproduzíveis: mesma entrada, mesmo número, em qualquer máquina.
- **F04-RE04** O cálculo de área **não** é refeito a cada renderização (cache por lista de feições).

### Fora de escopo
- **F04-FE01** Dissolver ou unir feições, descontar sobreposição ou calcular interseções.
- **F04-FE02** Outros sistemas de referência (SAD69, Córrego Alegre) e transformações por grade.
- **F04-FE03** Cálculo de área em m² por camada que não seja a principal na legenda (as demais aparecem só se ligadas à lista de dados).
- **F04-FE04** Geodésia avançada (linhas geodésicas, convergência de meridianos).

---

## 6. F05 — Modelos de layout e blocos

### Objetivo
Oferecer layouts prontos e personalizáveis (A3/A4, retrato/paisagem, 1 a 4 mapas) formados por blocos posicionados em milímetros, de modo que o usuário só escolha o modelo e preencha os dados.

### Comportamento esperado
- **F05-US01** Como analista, escolho um modelo organizado por categorias (Operacionais, Mapa único, Dois mapas, Quatro mapas, Principal e auxiliares, Localização regional e municipal, Temáticos e informações técnicas); a descrição aparece sob o seletor.
- **F05-US02** Como gestor, crio, edito, exporto e importo modelos pelo editor de blocos (Configurações > Modelos).
- **F05-US03** Como analista, uma tabela longa de vértices ou de dados continua em páginas seguintes.

Regras:
1. Um modelo define `pagina` (tamanho e orientação), `textos` e `blocos` (`id`, `tipo`, `x`, `y`, `w`, `h`, `props`); a ordem da lista é a ordem de sobreposição.
1a. **Ordem dos mapas:** cada bloco mapa tem `props.ordem`, de 1 a n (n = número de mapas, até 10), sem repetir nem pular. É a ordem em que os mapas recebem as imagens do card Imagens (mapa 1 ← 1ª imagem) e o número da legenda da imagem ("Imagem 1"); não depende da posição do bloco na lista. O mapa de ordem 1 é o **principal**: define o enquadramento das novas buscas de imagens e é a referência geográfica do GeoPDF (sempre georreferenciado, e em primeiro). No editor de modelos, o campo **Ordem** (lista 1º, 2º, ... até o número de mapas) troca a ordem com o mapa que a tinha; um mapa novo entra no fim da ordem e remover um mapa renumera os demais.
2. Tipos de bloco: mapa, localização, legenda, título, timbre, logotipo, texto, dados, responsável, fontes, cenas (imagens utilizadas), notas, norte, escala, tabela, imagem (figura), moldura, rodapé, entre outros; alguns são únicos por modelo.
3. Medidas de modelo e blocos em **mm**; a impressão usa `@page` com o tamanho do modelo.
4. Blocos cujo conteúdo não cabe são marcados como **estouro**; nenhum modelo do catálogo pode estourar com a camada de teste.
5. O card correspondente a um bloco fica inativo se o modelo não o tiver (ex.: Notas).
6. Modelos do usuário: até 30, até 400 KB cada, com validação de esquema ao salvar/importar.

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F05-CA01 | O catálogo de modelos carrega sem avisos e todos os modelos de `modelos.json` aparecem no seletor. | spec 01 |
| F05-CA02 | Cada modelo renderiza com ≥ 1 página e sem estouro. | spec 01 |
| F05-CA03 | O título é um campo único: 1ª linha título, demais subtítulos; não existe campo `subtitulo`. | spec 02, spec 03 |
| F05-CA04 | O editor de modelos abre sem erros e usa só componentes do DS (sem `<select>` nativo). | spec 10, spec 11 |
| F05-CA05 | Exportar e importar um modelo preserva blocos e propriedades. | manual (a automatizar) |
| F05-CA06 | O modelo "A4 retrato, 1 imagem" comporta a legenda com as três camadas fixas sem estouro. | spec 01 |
| F05-CA07 | Modelo com ordem de mapas ausente, repetida ou fora de 1 a n é rejeitado; os modelos do catálogo têm a ordem completa. | spec 18 |

### Casos de borda
- **F05-CB01** Modelo importado com JSON inválido, tipo de bloco desconhecido ou propriedade fora do intervalo: rejeitado com a mensagem do campo.
- **F05-CB02** Modelo com bloco fora da página: apontado na validação.
- **F05-CB03** Dois blocos únicos do mesmo tipo: rejeitado.
- **F05-CB04** Legenda com mais itens do que cabe: estouro sinalizado (o usuário ajusta colunas/altura).
- **F05-CB05** Limite de 30 modelos do usuário atingido: mensagem.
- **F05-CB06** Mudar de modelo com imagens já escolhidas: a lista de imagens é mantida; a imagem k vai para o mapa de ordem k do novo modelo, e as que passam do número de mapas ficam fora do layout.

### Restrições
- **F05-RE01** Esquema de propriedades de bloco declarado em `nucleo/blocos/tipos.js` e renderizador registrado por tipo.
- **F05-RE02** O editor de modelos só importa de `nucleo/` e `componentes/` (spec 08).
- **F05-RE03** A renderização é debounced (60 ms) e síncrona sobre o estado `st`.

### Fora de escopo
- **F05-FE01** Formatos além de A3/A4 sem criar modelo próprio; páginas de tamanho livre.
- **F05-FE02** Edição colaborativa ou histórico de versões de modelos.
- **F05-FE03** Edição WYSIWYG com arrastar/redimensionar no próprio papel (a edição de posição é pelo editor de modelos).

---

## 7. F06 — Temas e aparência do papel

### Objetivo
Garantir que o papel gerado siga a identidade visual do órgão (cores, títulos, tabelas, preenchimentos, marca d'água), trocável sem mexer no conteúdo.

### Comportamento esperado
- **F06-US01** Como analista, escolho o tema na seção "2. Estilo Visual e Cores".
- **F06-US02** Como gestor, crio, edito, importo, exporto e defino como padrão (estrela) temas próprios em Configurações > Temas, por um editor visual de variáveis.
- **F06-US03** Como analista, textos do layout (título, seções, textos) são editáveis **no próprio papel**, com realce de edição (traço interno de 0,5 mm azul), sem mudança de layout ao editar.

Regras:
1. Um tema é um CSS com seletor `.rpage[data-theme="id"]` que só define variáveis `--rp-*` (documentadas em `itens/temas/_tema.css`).
2. `css/report.css` usa apenas `--rp-*`; interface (`--ui-*`) e papel não se misturam.
3. Temas do usuário: até 50, validados (variáveis conhecidas, tamanhos de valor, sem conteúdo ativo).
4. O tema padrão (estrela) é aplicado ao abrir o aplicativo.

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F06-CA01 | Nos temas SEI, o título não tem linha inferior e o timbre tem a 1ª linha em negrito e as demais em caixa alta. | spec 04 |
| F06-CA02 | O CSS da interface só usa tokens `--ui-*`; papel e interface não se misturam; `.br-*` só onde permitido. | spec 13 |
| F06-CA03 | O fluxo criar → salvar → editar tema funciona no editor de temas. | spec 11 |
| F06-CA04 | Em edição no papel, o texto mostra o realce `inset 0 0 0 .5mm` azul, sem realce ao passar o mouse e sem selecionar tudo; o cursor vai ao ponto clicado. | manual (a automatizar) |
| F06-CA05 | O realce de edição não aparece na impressão. | inspeção |

### Casos de borda
- **F06-CB01** CSS de tema importado com variáveis desconhecidas ou construções perigosas (`@import`, `url()` externo, scripts): rejeitado.
- **F06-CB02** Tema referenciado nas definições que não existe mais: volta ao tema padrão e avisa.
- **F06-CB03** Tema do usuário com mesmo id de um oficial: o oficial prevalece.
- **F06-CB04** Cor de tema transparente onde só há opção opaca: o editor trata `transp` por variável.
- **F06-CB05** Limite de 50 temas do usuário: mensagem.

### Restrições
- **F06-RE01** Nenhum tema pode alterar a posição ou o tamanho dos blocos (apenas aparência).
- **F06-RE02** O editor de temas é isolado (`js/editores/temas/`) e só usa componentes do DS.
- **F06-RE03** Fontes institucionais não embarcadas podem não existir na máquina de quem imprime; os temas devem ter fonte substituta.

### Fora de escopo
- **F06-FE01** Modo escuro da interface (previsto só como segundo conjunto de tokens, não nesta versão).
- **F06-FE02** Fontes web carregadas de servidores externos.
- **F06-FE03** Temas por bloco (o tema vale para o papel inteiro).

---

## 8. F07 — Imagens de fundo (STAC, XYZ, GeoTIFF)

### Objetivo
Permitir que o mapa tenha imagem de satélite ou mapa base compatível com a escala, com a data de aquisição registrada, sem baixar nada além do recorte necessário.

### Comportamento esperado
- **F07-US01** Como analista, escolho o provedor e adiciono imagens a uma lista de até 10; a 1ª vai para o mapa 1 do modelo, a 2ª para o mapa 2, e assim por diante. Com as setas ▲ ▼ troco as imagens de lugar e, com isso, de mapa.
- **F07-US02** **STAC:** informo catálogo, coleção, período, nuvens máximas e número máximo; busco e vejo miniaturas no carrossel do GovBR-DS (5 por página, com setas e indicador de páginas). A janela tem áreas de tamanho fixo, sempre presentes: a caixa da miniatura (cinza até eu selecionar), o painel de dados e recursos (em branco até eu selecionar) e o carrossel; ela não muda de tamanho ao selecionar ou trocar de item. Ao selecionar uma, vejo a data, as nuvens e a cena (sem a coleção, que já escolhi na busca), a instrução "Marque uma imagem, composição ou índice para adicionar ao mapa." e quatro áreas recolhíveis (visual do Accordion do GovBR-DS), nesta ordem: **Imagens** (GeoTIFF; "imagens disponíveis no provedor"), aberta; **Composições** (coloridas, como a falsa cor; "composições calculadas internamente", F07, regra 12), fechada; **Índices** (NDVI, NBR…; "Índices calculados internamente"), fechada; e **Recursos** (PNG, XML e demais arquivos; "Recursos disponíveis apenas para download"), fechada. Aberta ou fechada, a área continua assim ao trocar de item, e o título diz quantos itens estão marcados. Nas áreas, os recursos do item (imagem RGB, bandas, metadados), em duas colunas, sem moldura nem linhas, com rolagem quando passam da altura da miniatura (só os recursos selecionados do serviço, F11-US04), cada um com uma caixa de marcar; ao abrir um item nada vem marcado (marcar o RGB por padrão fazia uma composição entrar na lista junto com ele). **Adicionar** põe na lista do card cada recurso GeoTIFF e cada composição marcados; **Download** grava os recursos marcados, brutos, onde eu escolher no diálogo Salvar do sistema. A janela continua aberta para eu adicionar outros recursos e itens da mesma pesquisa; os já adicionados mostram "na lista", mas podem entrar de novo como cópia (para a evolução de um incêndio, a NBR de antes do fogo entra uma vez para cada data, e cada cópia forma um par de diferença). Depois de Adicionar, as marcas do item são limpas, para um segundo clique não repetir a imagem sem querer. O visor mostra em vermelho o enquadramento do mapa que receberá a próxima imagem.
- **F07-US03** **XYZ:** escolho um mapa base cadastrado e adiciono.
- **F07-US04** **GeoTIFF local:** envio um `.tif/.tiff` como imagem do mapa.
- **F07-US05** Como revisor, a legenda de cada imagem traz a data de aquisição; o bloco de imagens utilizadas as lista.

Regras:
1. Lista de até 10 imagens (`state.imagens`), na ordem do card; a imagem k vai para o mapa de ordem k (F05, regra 1a). As que passam do número de mapas aparecem como "Fora do layout" e não são lidas. A lixeira remove; com a lista cheia, adicionar mostra um aviso.
1b. O arquivo de definições grava a lista na ordem (`imagens`: lista de `{ tipo, ... }`); arquivos locais não são gravados.
2. Imagens são recortadas ao quadro do mapa, reprojetadas para a zona UTM do layout e limitadas a 40 milhões de pixels (a resolução cai sozinha acima disso); janela de leitura de COG limitada a 6.144 px antes de usar níveis mais grossos da pirâmide.
3. Mapa sem imagem exibe "sem imagem de fundo".
4. Fontes de dados das imagens (STAC/XYZ) geram automaticamente as entradas no bloco de fontes.
5. A reamostragem e a compressão das imagens na impressão são configuráveis em Configurações > Geral.
6. A pesquisa STAC valida: ao menos uma coleção informada.
7. **Provedores STAC do aplicativo** (`itens/stac/fontes.json`): INPE Brazil Data Cube (padrão), AWS Earth Search e Microsoft Planetary Computer. Os servidores de busca e de imagem dos três estão nas permissões de host do manifesto; outros servidores pedem a permissão opcional na hora do uso.
8. **Miniatura:** a fonte pode informar um recurso de prévia (`miniatura`); sem ele, ou se o item não o tiver, vale o primeiro entre `thumbnail` e `rendered_preview`. Item sem nenhum deles mostra "Sem miniatura" e continua podendo ser adicionado.
9. **Assinatura (token SAS):** a fonte com `assinatura` (serviço de token, com `{colecao}`) tem os endereços do Azure Blob Storage assinados na hora da leitura: um token por coleção, guardado até 5 minutos antes de vencer (`msft:expiry`). O endereço guardado na lista e no arquivo de definições fica sem token. Endereços fora do Azure não são alterados.
10. **Recursos:** cada recurso GeoTIFF marcado vira uma imagem da lista (o item guardado leva só esse recurso, em `ativo`). Uma banda avulsa (1 amostra) é esticada de 2 a 98 % e sai em tons de cinza; a imagem RGB sai em cores. Recursos que não são GeoTIFF (JPEG, XML, JSON…) servem só para download. Com a lista cheia, os recursos que sobram não entram e a mensagem diz quantos.
11. **Download:** pelo diálogo de pasta (File System Access, no Chrome e no Edge), que abre em Downloads: cada recurso marcado é gravado aos poucos na pasta escolhida, nomeado `<item>_<recurso>.<extensão>`, com o progresso no card. O diálogo recusa a pasta pessoal, a Área de trabalho e a própria Downloads ("contém arquivos do sistema"): escolhe-se ou cria-se uma subpasta. Sem o diálogo (Firefox, Safari), cada arquivo é lido inteiro e entregue como download do navegador. Endereços do Azure são assinados (regra 9). Cancelar não é erro.
12. **Composições:** as receitas do aplicativo (`itens/stac/composicoes.json`: cor natural, falsa cor, agricultura / solo exposto e infravermelho de ondas curtas, com nomes que não citam a numeração de um sensor, NDVI, NDWI, NBR e, para vegetação seca (caatinga, cerrado), NBR2 e MIRBI) e as de Configurações > Composições (F11-US05) aparecem na janela de resultados, as coloridas (RGB) na área Composições e os índices na área Índices (as duas fechadas ao abrir), numa coluna, quando o item tem todas as bandas usadas; cada uma tem caixa de marcar e entra na lista como uma imagem (o item guardado leva a receita e o endereço de cada banda, em `composicao`; `ativo.chave` é o nome da receita). A banda é achada pelo nome comum do STAC (`eo:bands`, ou `bands` no STAC 1.1) num GeoTIFF de uma banda e, sem ele, pela chave do recurso. Sem a banda pedida, valem os nomes equivalentes do mesmo arquivo (`equivalencias`: `nir` → `nir08`, o infravermelho próximo do Landsat); o Sentinel-2, que tem `nir` (B08), continua com ela. Cada banda é lida e reprojetada em ponto flutuante, com escala e deslocamento do STAC (`raster:bands`); zero e nodata ficam sem dado (transparente). RGB: cada banda esticada de 2 a 98 %. Índice: a fórmula (só + − × ÷, parênteses e números, lida sem `eval`) pintada numa rampa de cores (do catálogo de rampas) entre o mínimo e o máximo. Composições limitadas a 16 milhões de pixels e janela de 4.096 px por banda. A receita chama as bandas pelo nome comum, e por isso a mesma composição vale para qualquer sensor que tenha as bandas (Sentinel-2, Landsat 5 a 9, CBERS...). A legenda da imagem diz o produto e as bandas usadas (`{produto}` do modelo), com a designação do sensor (`name` de `eo:bands`, sem o prefixo do instrumento: B08 → B8, OLI_B5 → B5, TM_B4 → B4; sem ela, a chave do recurso): ", composição Falsa cor (NIR, vermelho, verde) das bandas B8, B4 e B3" (Sentinel-2) ou "... das bandas B4, B3 e B2" (Landsat 5), ", índice NDVI das bandas B8 e B4" ou, no par ligado, ", diferença dNBR do índice NBR (área queimada) das bandas B8 e B12"; vazio para imagem e banda. Vegetação seca: na caatinga o dNBR de uma queima fica baixo (0,1 a 0,3), e a faixa larga do NBR (−0,5 a 1,0) a deixa quase branca; NBR2 (`(swir16 − swir22) / (swir16 + swir22)`, diferença de −0,1 a 0,3) e MIRBI (`10 × swir22 − 9,8 × swir16 + 2`, índice de 1,0 a 2,25) usam a rampa "Queima em vegetação seca" (cinza e quase branco até o limiar, depois amarelo, laranja, vermelho e vinho). O MIRBI aumenta com a queima, então antes − depois sai negativo: a diferença (−1,0 a 0,25) usa a mesma rampa invertida. As faixas são um ponto de partida, a ajustar em Configurações > Composições.
13. **Diferença de duas datas (dNBR, dNDVI):** a composição de índice com `diferenca` (no aplicativo: NDVI, NBR, NBR2 e MIRBI) mostra, na janela de resultados, o ícone de corrente depois do nome, só indicativo. Na lista do card, toda imagem dessa composição tem o botão de corrente: `link-slash` cinza e inativo (sem vizinha da mesma composição; o título diz por quê), `link-slash` azul (vizinha livre da mesma composição, acima ou abaixo: o clique liga as duas) e `link` azul (ligadas: a corrente fechada; o clique desliga). Ligadas, as duas contam como **uma imagem**: ocupam um mapa (a vaga da de cima) e o mapa mostra **antes − depois** do índice (positivo é perda: queima, desmatamento), pintado na rampa da diferença; antes e depois vêm da **data das cenas**, não da posição. Editar a composição em Configurações atualiza as imagens dela que já estão na lista (rampa, faixa, nome; se a fórmula passa a usar outras bandas, a imagem fica como estava e é preciso adicioná-la de novo). Cada imagem entra em um par só (com A–B ligadas, B não liga com C; para comparar B com C, adicione B de novo: a janela de resultados aceita a mesma imagem outra vez). Mesma data ou cenas que não se sobrepõem: o par não se forma e o botão avisa. Ligadas, as duas linhas da lista ficam com fundo azul-claro e andam juntas: as setas da de cima movem o par inteiro (e o par passa por cima de outro par inteiro), e a de baixo fica com os comandos desabilitados até o par ser desligado. Remover a de cima desfaz o par (a marca guarda a cena e a composição da vizinha, e nunca passa para outra). A marca vai no arquivo de definições (`ligada`, na imagem de cima). A legenda do mapa dá o período e o bloco de cenas, as duas cenas. Limite de 8 milhões de pixels. Máscara de nuvens: versão futura.

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F07-CA01 | Sem imagem, o mapa mostra o texto "sem imagem de fundo" e o layout é gerado. | spec 14 (captura) |
| F07-CA02 | Buscar sem coleção informada exibe "Informe ao menos uma coleção STAC". | inspeção |
| F07-CA03 | Resposta HTTP de erro do STAC mostra "STAC respondeu HTTP <código>". | inspeção |
| F07-CA04 | Imagem acima de 40 Mpx é reduzida sem falha. | manual |
| F07-CA05 | A legenda da imagem recebe a data de aquisição do item e, em composição, índice ou diferença, o produto (`{produto}`). | spec 20 |
| F07-CA06 | Tiles OSM carregam no aplicativo publicado (o navegador envia o Referer do site, exigido pela política de uso do OSM). | manual |
| F07-CA07 | A miniatura vem do recurso de prévia da fonte ou, na falta dele, de `thumbnail` ou `rendered_preview`; um item do Planetary Computer mostra o `rendered_preview`. | spec 19 |
| F07-CA08 | Endereço do Azure com fonte assinada recebe o token; o token é reaproveitado até perto de vencer e pedido de novo depois. | spec 19 |
| F07-CA09 | Earth Search e Planetary Computer: busca, miniatura e leitura da imagem no aplicativo publicado (CORS). | manual |
| F07-CA10 | Só recursos GeoTIFF entram na lista; o item guardado leva só o recurso escolhido; o arquivo baixado se chama `<item>_<recurso>.<extensão>`. | spec 19 |
| F07-CA11 | Download dos recursos marcados para a pasta escolhida, com o Planetary Computer assinado. | manual |
| F07-CA12 | A janela de resultados lista as composições que o item permite (bandas por nome comum ou chave, sem JP2 nem o recurso RGB); RGB e índice saem com sem-dado transparente; fórmula inválida é recusada sem `eval`. | spec 20 |
| F07-CA13 | Falsa cor e NDVI do Earth Search lidos e combinados no navegador. | manual |
| F07-CA14 | Landsat (`nir08`) recebe NDVI, falsa cor e NBR pela equivalência; com `nir` no item, a equivalência não entra. | spec 20 |
| F07-CA15 | Pares da diferença: estados cinza (sem par), azul aberta (pode ligar) e azul fechada (ligada), mesma composição e datas diferentes, um par por imagem, o par ocupa uma vaga, antes e depois pela data, antes − depois na rampa. | spec 20 |
| F07-CA16 | A janela de resultados deixa adicionar de novo imagem, composição ou índice que já está na lista (cópia, com o aviso "na lista") e limpa as marcas do item depois de Adicionar. | spec 20 |
| F07-CA17 | Editar uma composição em Configurações (ou restaurar a do aplicativo) atualiza as imagens dela que já estão na lista: rampa, faixa, nome e fórmula com as mesmas bandas; o par ligado continua; fórmula com outras bandas não muda a imagem (é preciso adicioná-la de novo). | spec 20 |
| F07-CA18 | Par ligado na lista do card: fundo azul-claro nas duas linhas; as setas da de cima movem as duas juntas (o par continua ligado e passa por cima de outro par inteiro); a de baixo fica sem comandos até desligar. | spec 20 |
| F07-CA19 | Linha da imagem na lista do card em duas linhas: em cima posição, mapa (ou "Fora do layout") e produto (recurso, composição, mapa base ou arquivo); embaixo, menor, data dd/mm/aaaa, origem e o que distingue a imagem (bandas da composição, cena do recurso, "dNBR até/desde" no par); a dica traz o texto completo. | spec 20 |

### Casos de borda
- **F07-CB01** **Rede indisponível** ou servidor STAC/XYZ fora do ar: mensagem no ponto da ação; o layout continua sendo gerado sem a imagem; nenhuma exceção não tratada.
- **F07-CB02** Servidor sem CORS ou sem permissão de host: mensagem pedindo a permissão opcional do domínio; sem a permissão, a imagem não é carregada.
- **F07-CB03** Zoom acima de 19 em XYZ: limitado ao zoom máximo.
- **F07-CB04** GeoTIFF sem CRS identificável: usa a definição EPSG/GeoKeys; se nada identificar e for imagem do BDC, assume o Albers do BDC; senão erro.
- **F07-CB05** Busca STAC sem resultados: a janela "Imagens encontradas (0)" abre do mesmo jeito, com a mesma disposição; o carrossel mostra uma só miniatura com "nenhuma imagem encontrada" e Adicionar e Download ficam desligados.
- **F07-CB05a** Janela "Imagens encontradas" (telas grande e pequena): a miniatura grande e, em tela pequena (abaixo de 992 px), cada miniatura do carrossel têm o ícone de expandir no canto superior esquerdo; a imagem expandida ocupa o corpo da janela, entre os divisores do cabeçalho e do rodapé, cobrindo as áreas recolhíveis e o carrossel (em tela pequena, só a área das áreas recolhíveis), e o ícone de fechar volta ao normal (Esc também). Os ícones de expandir e fechar têm fundo transparente e cor branca. O carrossel mostra a data em dd/mm/aaaa. As áreas recolhíveis são Imagens (aberta), Composições, Índices, Recursos e Detalhes (data, nuvens e cena), uma aberta por vez. Em tela pequena a miniatura grande some, o carrossel tem 2 miniaturas por página e acima dele ficam só as áreas recolhíveis.
- **F07-CB06** **Concorrência:** trocar o modelo, a escala ou o enquadramento durante o carregamento de uma imagem; o resultado atrasado não deve sobrescrever o estado mais novo (*a confirmar; Q04*).
- **F07-CB07** Imagem não cobre o quadro: a parte sem cobertura fica sem fundo.
- **F07-CB08** Serviço de token fora do ar ou sem token na resposta: a imagem não é lida e a mensagem diz que o serviço de token falhou; a miniatura não aparece.
- **F07-CB08** Pedido a muitos tiles: limite de pixels reduz a resolução em vez de falhar.
- **F07-CB09** Item sem alguma banda da receita (ex.: Landsat sem `swir22` com o nome comum esperado): a composição não aparece para ele. Divisão por zero no índice: pixel transparente.

### Restrições
- **F07-RE01** A única rede usada é a das consultas escolhidas; dados do usuário (feições) **não** são enviados.
- **F07-RE02** Permissões de host fixas: `data.inpe.br` e `tile.openstreetmap.org`; as demais são opcionais, concedidas pelo usuário por domínio.
- **F07-RE03** Provedores/serviços cadastrados pelo usuário: até 50 de cada.
- **F07-RE04** Tiles OSM respeitam a política de uso (User-Agent identificado, sem varredura).

### Fora de escopo
- **F07-FE01** Mosaico de várias cenas no mesmo mapa; correção atmosférica; composição de bandas.
- **F07-FE02** Download de cenas inteiras para uso offline.
- **F07-FE03** Autenticação em serviços protegidos.
- **F07-FE04** Servidores XYZ de uso futuro "guardados" (cadastro existe; uso em fluxos adicionais não é desta versão).

---

## 9. F08 — Conteúdo do layout (cabeçalho, dados, fontes, notas, responsável, logotipo, norte, escala)

### Objetivo
Preencher o documento com o conteúdo textual e institucional exigido pelo processo (órgão, título, identificação do processo, fontes dos dados, responsável técnico), com listas padronizadas do órgão.

### Comportamento esperado
- **F08-US01** **Cabeçalho:** escolho o timbre (órgão, até 4 linhas) e escrevo o título em um único campo multilinha (1ª linha título, demais subtítulos).
- **F08-US02** **Dados:** escolho o tipo (Nome, CPF/CNPJ, Processo nº…), preencho e adiciono; a lista compõe o bloco de dados; itens automáticos (área, centróide, município) podem ser inseridos.
- **F08-US03** **Fontes:** adiciono fontes cartográficas (ex.: IBGE); valem para o layout inteiro; sugestões vêm do catálogo e de Configurações > Fontes.
- **F08-US04** **Notas:** escrevo notas do layout quando o modelo tem o bloco Notas.
- **F08-US05** **Responsável:** escolho nome/cargo de listas padronizadas, local e data; a cidade do rodapé é a localização informada.
- **F08-US06** **Logotipo e norte:** escolho logotipos da galeria (catálogo + SVG próprio) e a seta de norte; configuro decorações do mapa (grade, moldura, escala gráfica).

Regras:
1. Itens automáticos de dados são derivados das camadas (área soma de F04; "centróide" é o ponto na superfície; município pela malha IBGE) e se recalculam quando a principal muda.
2. SVG de logotipo do usuário: até 512 KB, com `xmlns` e `viewBox`, **sem scripts, `foreignObject`, handlers `on*` nem `javascript:`**.
3. Timbre do usuário: até 4 linhas e 400 caracteres; nome do timbre até 30 caracteres.
4. Campos de texto livres limitados a 200 caracteres onde há `fieldLength`; cargos até 120 caracteres e 3 linhas.
5. Escala gráfica: modelos de barra (alternada etc.) e comprimento arredondado entre mín. e máx. em mm do bloco.
6. Interface: "seção <nome>", nunca "card N".

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F08-CA01 | O título é um único campo; a 1ª linha vira `h1` e as demais `h2`; o tema define os paddings. | spec 02 |
| F08-CA02 | Logotipos e setas de norte do catálogo carregam seus SVGs. | spec 12 |
| F08-CA03 | Um SVG com `<script>` ou `onload=` é rejeitado como logotipo. | inspeção |
| F08-CA04 | Os itens automáticos refletem a área soma e o ponto na superfície da principal. | spec 15 (área/ponto) |
| F08-CA05 | O diálogo Configurações (todas as abas) abre sem erro e a versão exibida vem do `manifest.webmanifest`. | spec 10 |
| F08-CA06 | O aviso de rodapé usa a localização do responsável. | manual |

### Casos de borda
- **F08-CB01** Valor de dado vazio ou só espaços: não adiciona o item.
- **F08-CB02** CPF/CNPJ inválidos: o campo é texto livre, não há validação de dígitos (ver Q05).
- **F08-CB03** Item automático sem camada carregada: o card mostra "sem como calcular".
- **F08-CB04** Texto maior que o bloco: estouro sinalizado.
- **F08-CB05** Município não encontrado para o ponto (fora do Brasil/limites): item de município omitido ou "—"; sem erro.
- **F08-CB06** SVG sem `viewBox` ou maior que 512 KB: rejeitado com o motivo.
- **F08-CB07** Limite de 100 itens por catálogo do usuário (fontes, dados, legendas) e 200 pessoas: mensagem.

### Restrições
- **F08-RE01** Dados do processo (nome, CPF/CNPJ) permanecem locais e só vão para o documento e para as definições salvas pelo próprio usuário.
- **F08-RE02** O bloco de fontes de imagens é gerado automaticamente e não editável diretamente.
- **F08-RE03** Catálogos do aplicativo que não carregam: valem os padrões e um aviso informa o motivo.

### Fora de escopo
- **F08-FE01** Validar CPF/CNPJ, consultar cadastros ou integrar a sistemas (SEI, CAR, SICAR).
- **F08-FE02** Assinatura digital, carimbo de tempo ou QR code de autenticidade.
- **F08-FE03** Texto formatado (negrito/itálico por trecho) além do que o tema define.

---

## 10. F09 — Localização regional e municipal

### Objetivo
Situar a área no território (município, UF) para quem lê o documento, com mapa de localização e texto do município obtidos de forma automática e offline.

### Comportamento esperado
- **F09-US01** Como revisor, o mapa de localização mostra a posição da área no município ou na região.
- **F09-US02** Como analista, o município e a UF da principal aparecem como item automático e a distância à divisa mais próxima é conhecida.

Regras:
1. A malha IBGE embarcada é indexada por caixa envolvente; o município é o que contém o ponto na superfície (teste de ponto no anel feito pelo JSTS).
2. Carregamento sob demanda (≈ 0,2 s para ler e indexar); o resultado é guardado.
3. Bloco "localização" com enquadramento por município ou região, conforme propriedade do bloco.

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F09-CA01 | Para a área de exemplo (Paraíba), o município localizado é o esperado. | manual (a automatizar) |
| F09-CA02 | A localização não bloqueia a interface (carregamento assíncrono). | manual |
| F09-CA03 | Todos os modelos com bloco de localização renderizam sem estouro. | spec 01 |

### Casos de borda
- **F09-CB01** Ponto exatamente sobre divisa: conta como dentro do primeiro município testado; a distância à divisa é informada.
- **F09-CB02** Ponto no mar ou em ilha: município não encontrado → item omitido.
- **F09-CB03** Falha ao carregar a malha: mensagem; o restante do layout é gerado.
- **F09-CB04** Municípios com buracos (enclaves): o furo é respeitado no teste de pertinência.

### Restrições
- **F09-RE01** Sem rede: a malha está em `itens/malha-ibge/`, dividida por estado (≈ 5 m de quantização; 4,6 MB, 1,5 MB compactada).
- **F09-RE02** A malha não é simplificada adicionalmente (piora a localização perto de divisas).

### Fora de escopo
- **F09-FE01** Geocodificação por endereço; busca de município por nome.
- **F09-FE02** Atualizar a malha pelo IBGE.
- **F09-FE03** Divisões além de município e UF.

---

## 11. F10 — Saída: impressão/PDF e GeoPDF

### Objetivo
Entregar o layout em PDF fiel ao tamanho do modelo e, quando exigido, em **GeoPDF** (georreferenciado), que abre em QGIS, Acrobat e Avenza com medições corretas.

### Comportamento esperado
- **F10-US01** Como analista, **Imprimir** usa a impressão do navegador no tamanho de página do modelo, com margens zero.
- **F10-US02** Como analista, para GeoPDF: imprimo em PDF (destino "Salvar como PDF", Margens: Nenhuma, Escala: 100%) e, no diálogo "Georreferenciar PDF" (botão **GeoPDF** do rodapé), escolho só o PDF impresso.
- **F10-US03** Como revisor, no GeoPDF cada mapa com "Georreferenciar" ligado tem coordenadas e medidas reais.

Regras:
1. A página impressa usa `@page` com o tamanho do modelo; elementos de edição não aparecem na impressão.
2. **GeoPDF** (ISO 32000, `/VP` e `/Measure /GEO`): cada bloco Mapa georreferenciável vira uma região da página (`/BBox`) ligada ao terreno por quatro pontos de controle (cantos do quadro) no UTM SIRGAS 2000 da zona do layout.
3. A posição de cada mapa na página vem do modelo; **marcas de registro** conferem que o PDF foi impresso a 100% e sem margens.
4. **Marcas de dados**: antes de qualquer impressão (botão ou Ctrl+P), uma grade de marcas no alto de cada página grava o que o GeoPDF precisa (papel, total de páginas, zona UTM e, por mapa, página, retângulo e quadro no terreno), com CRC-16. O PDF impresso basta: o georreferenciamento não pede o arquivo de definições.
5. A biblioteca pdf-lib é carregada na primeira vez que for preciso.

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F10-CA01 | O diálogo "Georreferenciar PDF" abre sem erros. | spec 10 |
| F10-CA02 | PDF impresso com escala diferente de 100% ou com margens é recusado com mensagem. | manual |
| F10-CA03 | O plano gravado nas marcas volta igual na leitura; dados corrompidos, páginas de impressões diferentes ou PDF sem marcas de dados são recusados com mensagem. | spec 22 |
| F10-CA04 | O GeoPDF gerado abre em QGIS e Acrobat com a coordenada do canto correta (tolerância a definir). | **manual — pendente (Q06)** |
| F10-CA05 | Um layout de várias páginas gera o GeoPDF só nas páginas com mapa georreferenciável. | manual |

### Casos de borda
- **F10-CB01** PDF que junta páginas de impressões diferentes: os dados das páginas não conferem; o GeoPDF é recusado.
- **F10-CB02** PDF não é um PDF/Print do navegador (sem marcas de registro ou de dados): recusado.
- **F10-CB03** Imagem do mapa muito grande: a impressão usa a reamostragem configurada para não estourar memória.
- **F10-CB04** Navegador com margens padrão: a conferência falha e orienta ajustar.
- **F10-CB05** Mapa de localização sem georreferência ligada: não vira região georreferenciada.
- **F10-CB06** Falha ao carregar pdf-lib: mensagem; o PDF comum continua disponível.

### Restrições
- **F10-RE01** Tudo local: o PDF original é lido e reescrito no navegador.
- **F10-RE02** Georreferência só no UTM SIRGAS 2000 da zona do layout.
- **F10-RE03** O resultado deve ser aberto em leitores com suporte a `/Measure /GEO`.
- **F10-RE04** Até 15 mapas georreferenciáveis por layout (limite do formato das marcas de dados). As regiões do GeoPDF se chamam "Mapa 1", "Mapa 2"…, na ordem dos blocos do modelo.

### Fora de escopo
- **F10-FE01** Gerar o PDF sem a impressão do navegador (renderização própria).
- **F10-FE02** Exportar para GeoTIFF, shapefile ou DXF a partir do layout.
- **F10-FE03** Georreferenciar mapas rotacionados ou em projeção diferente da UTM do layout.

---

## 12. F11 — Definições do layout e itens do usuário (Configurações)

### Objetivo
Permitir refazer um layout exatamente como foi feito (arquivo de definições) e manter padrões pessoais ou institucionais (catálogos do usuário) entre sessões.

### Comportamento esperado
- **F11-US01** Como analista, **Salvar** grava em um `.json` os arquivos, os papéis das camadas, os campos e as imagens escolhidas; **Carregar definições** refaz o layout.
- **F11-US02** Como gestor, em Configurações defino: Geral (impressão), Cálculos, Unidades, Escalas, Modelos, Temas, STAC, Composições, XYZ, Logotipos, Timbres, Legenda (modelos de camada), Fontes, Dados, Equipe/cargos; com a **estrela** marco o padrão aplicado ao abrir.
- **F11-US03** Como analista, os padrões estrelados entram sozinhos ao abrir o aplicativo.
- **F11-US04** Como gestor, ao cadastrar um serviço STAC informo nome, endereço, coleções, **recursos selecionados**, **recurso de miniatura** e **serviço de token SAS** (os quatro últimos opcionais). Recursos selecionados (ex.: `TCI`) limitam a lista da janela de resultados a esses nomes, sem diferenciar maiúsculas; vazio lista todos. O recurso usado no mapa é escolhido na janela de resultados (F07-US02). O nome do serviço é também o texto da fonte na legenda da imagem (`{fonte}`). **Testar servidor** percorre o caminho do card Imagens e mostra cada etapa (✓ funciona, ! aviso, ✗ impede): página da API e busca, coleção com imagem RGB, busca de um item, recurso RGB, miniatura e leitura dos primeiros bytes da imagem. A coleção encontrada (com o campo vazio) e um serviço de token que funcionou são preenchidos no formulário.
- **F11-US05** Como gestor, em **Composições** cadastro composições de bandas STAC: nome, tipo **RGB** (bandas no vermelho, no verde e no azul) ou **índice** (fórmula, valor mínimo e máximo e a **rampa de cores**, escolhida numa lista que mostra o nome curto e a faixa de cada rampa; e, marcando **Habilitar cálculo de índice de diferença temporal**, a faixa e a rampa dessa diferença). As rampas vêm do catálogo do aplicativo (`itens/rampas/rampas.json`: sequenciais para o índice, divergentes para a diferença, entre elas três de severidade de queima: Severidade USGS, a padrão da diferença e a do dNBR, Fogo sobre fundo neutro e Cicatriz incandescente; as receitas do catálogo citam a rampa pelo id); a composição do usuário guarda as cores da rampa escolhida. As do aplicativo aparecem com cadeado e **se editam sem perder o original**: o lápis abre a composição no formulário e Atualizar grava a minha versão, que ocupa o lugar dela em toda a interface com o mesmo id (marca "editado" na lista; a seta no lugar do cadeado, ou **Restaurar padrão do aplicativo** no formulário, apaga a minha versão depois de confirmar). Se o aplicativo trouxer outra versão da original, a marca vira "original atualizado". Nome repetido de outra composição do aplicativo é recusado. As composições entram na janela de resultados (F07, regra 12).
- **F11-US06** Como gestor, posso **editar os itens que vêm com o aplicativo** em STAC, Composições, Legendas, Dados, Mapa base (XYZ), Cargos e Timbres: o lápis abre o item no formulário e, ao Atualizar, grava uma cópia minha que passa a valer no lugar do original (marca "editado" na lista). **Restaurar padrão do aplicativo** apaga a cópia e o original volta. Se uma versão nova do aplicativo mudar o original, a cópia fica marcada "original atualizado". Em Dados e Timbres o nome fica fixo (o padrão estrelado é guardado pelo nome); Fontes, Logotipos, Temas e Modelos não têm edição do oficial (Fontes é só o nome; os outros já têm cópia ou editor próprios).

Regras:
1. O arquivo tem `app: "emilayout"`; outros arquivos são recusados com "Este arquivo não é uma definição do EMILayout".
2. Conteúdo salvo inclui: título, timbre, cabeçalho, escala, camadas (id, arquivo, texto, estilo, principal), **ordem das camadas** (`ordemCamadas`), **visibilidade dos limites** (`municipiosVisivel`), **estilo das camadas fixas** (`estiloFixas`), notas, imagens, logotipos, norte, decorações, fontes, responsáveis, tema.
3. Ao carregar, cada camada passa pela mesma validação de F01.
4. Itens do usuário ficam em `chrome.storage` com limites e validação (saneamento por tipo).
5. Itens do aplicativo (catálogos) sempre prevalecem sobre nomes repetidos do usuário.

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F11-CA01 | Coletar e validar definições faz ida e volta com o título multilinha e sem `subtitulo`. | spec 03 |
| F11-CA02 | `ordemCamadas`, `municipiosVisivel` e `estiloFixas` são gravados. | spec 14 |
| F11-CA03 | Arquivo JSON inválido ou de outro aplicativo é recusado com a mensagem específica. | inspeção |
| F11-CA04 | Configurações abre com todas as abas sem erros. | spec 10 |
| F11-CA05 | Ao carregar definições com camada inválida, a camada é ignorada com aviso. | inspeção |
| F11-CA06 | Definições com `estiloFixas` inválido voltam ao padrão sem erro. | spec 14 |
| F11-CA07 | Testar servidor distingue: servidor sem resposta ou sem busca; nenhuma coleção RGB; busca vazia; item sem recurso RGB (aviso: lista os recursos e testa a leitura de um GeoTIFF); item sem GeoTIFF; recursos selecionados que não existem no item (aviso); miniatura ausente (aviso); imagem que exige login ou chave (HTTP 401/403, não suportado); imagem no Azure que precisa de token (tenta `/api/sas/v1/token/{colecao}` na origem da API e, se funcionar, preenche o campo). | spec 19 |
| F11-CA08 | Serviço de token que não é endereço https é recusado no formulário e no saneamento. | spec 19 |
| F11-CA09 | Composição do usuário é saneada (fórmula, bandas, faixa e cores válidas); a aba Composições está descrita e ligada, com as rampas em select (faixa de cores na opção) e a diferença em caixa de marcar; as rampas do catálogo são válidas e as receitas oficiais as citam pelo id. | spec 20 |
| F11-CA10 | Item do aplicativo editado vira cópia do usuário (`substitui`, `base`), uma por item, que o substitui com o mesmo id; restaurar apaga a cópia; original mudado marca a cópia como desatualizada. | specs 95 e 20 |

### Casos de borda
- **F11-CB01** JSON truncado ou com tipos errados: recusado; o estado atual não é alterado.
- **F11-CB02** Referência a tema, logotipo, modelo ou provedor que não existe mais: valor padrão e aviso.
- **F11-CB03** Definições muito grandes (várias camadas): gravação em um arquivo; sem limite explícito (Q07).
- **F11-CB04** `chrome.storage` cheio ou indisponível: mensagem; nada é perdido do estado em memória.
- **F11-CB05** Duas abas do aplicativo alterando os mesmos itens do usuário: vale o último a gravar (sem bloqueio).
- **F11-CB06** Importar tema/modelo/logotipo acima do limite de tamanho: rejeitado com o limite.

### Restrições
- **F11-RE01** Limites do usuário: logotipos 50, provedores 50, STAC 50, legendas 100, fontes 100, pessoas 200, cargos 100, timbres 50, dados 100, modelos 30, temas 50; nome até 60 caracteres; SVG até 512 KB; modelo até 400 KB.
- **F11-RE02** Dados locais no navegador; nada sincronizado com servidor.
- **F11-RE03** Permissões da extensão: `declarativeNetRequest`, `downloads` (Download dos recursos STAC), `storage`.

### Fora de escopo
- **F11-FE01** Sincronização entre máquinas, contas ou compartilhamento em nuvem.
- **F11-FE02** Migração de formatos antigos de definições.
- **F11-FE03** Controle de acesso por perfil.

---

## 13. F12 — Qualidade: arquitetura, interface e testes

### Objetivo
Manter o código evolutivo e a interface consistente, com regressão automática do que é crítico e uma lista explícita do que só se confere à mão.

### Comportamento esperado
- **F12-US01** Como desenvolvedor, violações de dependência, de tokens ou de imports quebrados falham nos testes.
- **F12-US02** Como usuário, todos os diálogos usam os componentes do Gov.br DS e o mesmo comportamento de selects, campos numéricos e tooltips.
- **F12-US03** Como desenvolvedor, cada funcionalidade nova ou correção traz uma asserção em um spec.

### Critérios de aceite
| ID | Critério | Verificação |
|---|---|---|
| F12-CA01 | `node run.js` executa todos os specs e termina com "N/N specs ok". | spec 01–15 |
| F12-CA02 | Nenhum módulo de `nucleo/`, `oficiais/`, `persistencia/` importa de `ui/`, `main.js`, `editores/` ou cards. | spec 08 |
| F12-CA03 | Todo `import` resolve para arquivo e export existentes (inclui módulos carregados só sob demanda). | spec 09 |
| F12-CA04 | CSS da interface sem cor literal, sem token do DS direto, sem `px` onde há token. | spec 13 |
| F12-CA05 | Campo numérico (spins), tooltip e select do DS funcionam e são os componentes únicos. | spec 07 |
| F12-CA06 | Os editores de modelos e de temas não usam `<select>` nativo. | spec 11 |

### Casos de borda
- **F12-CB01** Módulo carregado só sob demanda com import quebrado: pego por `spec 09`.
- **F12-CB02** Falha de rede externa durante os testes: o runner ignora erros de rede e só falha por erros de página/console reais.
- **F12-CB03** Chromium do Playwright ausente: o `README` descreve `npx playwright install chromium`.

### Restrições
- **F12-RE01** Testes automatizados usam Playwright/Chromium e um servidor estático próprio em porta livre; sem rede.
- **F12-RE02** `window.__emilayout` é um gancho de teste mantido de propósito.
- **F12-RE03** Reutilizar componentes de `componentes/`; antes de criar um novo, procurar o existente.
- **F12-RE04** Sem fator global de escala de fonte; usar os tokens do DS.

### Fora de escopo
- **F12-FE01** Testes em Firefox ou Safari (a extensão é só para Chrome).
- **F12-FE02** Cobertura de código como métrica obrigatória.
- **F12-FE03** Acessibilidade certificada (WCAG formal); segue-se o comportamento acessível do DS.

---

## 14. Rastreabilidade, decisões e questões em aberto

### Rastreabilidade (teste → funcionalidade)
| Spec | Funcionalidades cobertas |
|---|---|
| 01-modelos | F04, F05, F09, F03 (catálogo) |
| 02-titulo | F05, F08 |
| 03-definicoes | F05, F11 |
| 04-temas-sei | F06 |
| 05-legenda | F03 |
| 06-editar-camada | F03 |
| 07-componentes | F12 |
| 08-arquitetura | F12 |
| 09-imports | F12 |
| 10-dialogos | F08, F10, F11 |
| 11-editores | F05, F06, F12 |
| 12-itens | F08 |
| 13-tokens | F06, F12 |
| 14-camadas-fixas | F01, F02, F03, F11 |
| 15-geometria | F01, F02, F04, F08 |

### Decisões registradas
| ID | Decisão | Motivo |
|---|---|---|
| D01 | A área total é a soma das áreas das feições, com a sobreposição contada em duplicidade. | Evitar união/dissolução, que pesa em camadas grandes e foge do escopo; o aviso de mais de uma feição informa. |
| D02 | O "centróide" é o ponto na superfície, mantendo o nome "Centróide". | Garante um ponto dentro da área em polígonos côncavos ou com várias partes. |
| D03 | A geometria usa JSTS sobre Albers (proj4); funções próprias de área, centróide e ponto-no-anel foram removidas. | Credibilidade: mesmos algoritmos de GEOS/QGIS/GDAL. |
| D04 | Camada inválida (polígono, linha ou ponto) não carrega. | Evitar layouts com números errados; o usuário corrige o arquivo na origem. |
| D05 | Verificações espaciais entre feições foram retiradas. | Fora do escopo e custosas em camadas grandes. |
| D06 | Camadas fixas usam a mesma janela e o mesmo modelo de estilo das camadas de arquivo. | Uma só experiência de edição; sem diálogo exclusivo. |
| D07 | Limites municipais ficam visíveis por padrão e podem ser ocultados; a malha é carregada sob demanda. | Útil por padrão, sem custo quando não precisa. |

### Questões em aberto
| ID | Questão | Dono sugerido |
|---|---|---|
| Q01 | Qual o tempo de validação e de análise com camadas grandes (por exemplo, 50 mil vértices ou 100 mil pontos)? Definir um limite de aceitação (ex.: < 2 s) e medir. | Dev |
| Q02 | Fornecer valores de referência de área calculados no QGIS/GDAL e fixar a tolerância aceitável (F04-CA05). | Gestor/Dev |
| Q03 | A projeção Albers do Brasil é aceitável para áreas fora do território nacional? Definir regra (aviso ou outra projeção). | Gestor |
| Q04 | Confirmar e testar o descarte de resultado atrasado para imagens ao mudar o estado durante o carregamento (F07-CB06). | Dev |
| Q05 | Validar dígitos de CPF/CNPJ ou manter texto livre? | Gestor |
| Q06 | Roteiro de aceite manual do GeoPDF em QGIS, Acrobat e Avenza (coordenadas de referência e tolerância). | Gestor |
| Q07 | Limite de tamanho do arquivo de definições e de cada arquivo vetorial. | Dev |
| Q08 | Há necessidade de um aviso quando as feições de uma camada se sobrepõem, apesar de D05? Hoje não há. | Gestor |

### Como alterar esta especificação
1. Proponha a mudança alterando o item (ou criando um) e o critério de aceite afetado.
2. Atualize ou crie o teste correspondente (ou marque a verificação como `manual`).
3. Registre decisões que mudem o comportamento na tabela "Decisões registradas".
4. Só então altere o código; a especificação e o código devem sair juntos no mesmo conjunto de mudanças.

import { montarConfiguracoes } from '#modulos/editores/configuracoes/montar.js';
import { TAMANHOS_CACHE } from '../../persistencia/preferencias.js';
import { FONTE_MAX, FONTE_MIN, FONTES, NOME_FEICAO } from '../../nucleo/rotulos-opcoes.js';
import { CASAS_MAX, CASAS_PADRAO } from '../../nucleo/casas-decimais.js';
import { DESENHO_PADRAO, DISTANCIAS } from '../../nucleo/desenho-opcoes.js';
import { IDADE_MAX, PRECISAO_MAX } from '../../nucleo/gps/leituras.js';
import { FUNCOES_CENTROIDE, METODOS, MEDICAO_PADRAO, PROJECOES_BUFFER, PROJECOES_DE, SISTEMAS } from '../../nucleo/geo/medicao.js';

/**
 * Abas da janela de Configurações do EMIMap: Geral (Habilitar dicas e complementos), Cálculos (método e projeção da área e do comprimento, projeção do buffer; ids med-<area|comprimento|buffer>-<metodo|sistema|projecao|def|msg>, o buffer só com projeção),
 * Unidades (formato das coordenadas, unidades de área e de comprimento; ids pref-<coordenadas|area|comprimento>, e as casas decimais de cada um, pref-casas-<coordenadas|area|comprimento>),
 * Rótulos (o nome da feição que o botão Rótulos mostra, rot-nome, com o tamanho da fonte, rot-fonte-nome, e as medidas que o botão Rotular medidas mostra em cada tipo de feição; ids rot-<tipo>-<opção>, com o tamanho da fonte de cada uma, rot-fonte-<tipo>-<opção>), Desenho (opções do desenho na edição, ids des-<opção>) e Mapa base (a lista dos
 * mapas base, com o que está em uso, e o cadastro de um novo; ids settings-mapabase-<tipo|nome|url|arquivo|arquivo-nome|credito|add|msg|count|list>: Servidor XYZ ou Arquivo PMTiles; e o cache para uso sem internet,
 * settings-mapabase-cache, -cache-mb, -cache-limpar, -cache-msg)
 * e Rotas (redes de ruas .efrb, ids rotas-<carregar|msg|redes-count|redes-list>, tratadas em pesquisa/redes.js; endereços
 * cadastrados, ids rotas-endereco-<nome|coord|gps|add> e rotas-enderecos-<msg|count|list>, nas preferências).
 * O HTML sai de editores/configuracoes/montar.js; o comportamento está em configuracoes-composicao.js (preferências) e em ui/complementos-aba.js.
 * Roda antes de main.js (app.html), para os elementos já existirem quando os módulos do app os procurarem.
 */
/** Blocos de uma medida da aba Cálculos: método, sistema geodésico (só no geodésico), projeção (só no planimétrico; o
 *  Albers só na área) e, em "Outra", o código EPSG ou a definição proj4 */
const escolha = (qual, titulo) => [
    { sub: titulo },
    { selecao: { id: `med-${qual}-metodo`, rotulo: 'Método', opcoes: Object.entries(METODOS), padrao: MEDICAO_PADRAO[qual].metodo } },
    { selecao: { id: `med-${qual}-sistema`, rotulo: 'Sistema geodésico', opcoes: Object.entries(SISTEMAS), padrao: MEDICAO_PADRAO[qual].sistema, idCampo: `med-${qual}-sistema-campo` } },
    { selecao: { id: `med-${qual}-projecao`, rotulo: 'Sistema de projeção', opcoes: Object.entries(PROJECOES_DE[qual]), padrao: MEDICAO_PADRAO[qual].projecao, idCampo: `med-${qual}-projecao-campo` } },
    { campo: { id: `med-${qual}-def`, rotulo: 'Código EPSG ou definição proj4', dica: 'EPSG:31984 ou +proj=…', max: 500, idCampo: `med-${qual}-def-campo`, oculto: true } },
    { msg: `med-${qual}-msg` },
];
/** Bloco do buffer: só a projeção (o buffer é sempre plano) e, em "Outra", o código EPSG ou a definição proj4 */
const escolhaBuffer = () => [
    { sub: 'Buffer' },
    { selecao: { id: 'med-buffer-projecao', rotulo: 'Sistema de projeção', opcoes: Object.entries(PROJECOES_BUFFER), padrao: MEDICAO_PADRAO.buffer.projecao, idCampo: 'med-buffer-projecao-campo' } },
    { campo: { id: 'med-buffer-def', rotulo: 'Código EPSG ou definição proj4', dica: 'EPSG:31984 ou +proj=…', max: 500, idCampo: 'med-buffer-def-campo', oculto: true } },
    { msg: 'med-buffer-msg' },
];

/** Campo Casas decimais da aba Unidades, ao lado do formato ou da unidade a que se refere */
const casas = (qual, nome, padrao) => ({ id: `pref-casas-${qual}`, rotulo: 'Casas decimais', tipo: 'numero', attrs: { min: '0', max: String(CASAS_MAX), step: '1', value: String(padrao), inputmode: 'numeric', 'aria-label': 'Casas decimais ' + nome } });

/** Campo Tamanho da fonte (px) da aba Rótulos, ao lado do rótulo a que se refere */
const fonte = (qual, nome, padrao) => ({ id: `rot-fonte-${qual}`, rotulo: 'Tamanho da fonte', tipo: 'numero', attrs: { min: String(FONTE_MIN), max: String(FONTE_MAX), step: '1', value: String(padrao), inputmode: 'numeric', 'aria-label': 'Tamanho da fonte ' + nome } });

/** Linha da grade de Rótulos das medidas: a caixa da medida e o tamanho da fonte dela */
const medida = (tipo, opcao, rotulo, nome) => [{ marcar: { id: `rot-${tipo}-${opcao}`, rotulo } }, { campo: { ...fonte(`${tipo}-${opcao}`, nome, FONTES[tipo][opcao]), semRotulo: true } }];

montarConfiguracoes({
    abas: [
        {
            id: 'geral', rotulo: 'Geral',
            blocos: [
                { sub: 'Dicas' },
                { marcar: { id: 'pref-dicas', rotulo: 'Habilitar dicas' } },
                { nota: 'Exibe orientações sobre o uso das ferramentas e o nome dos botões.' },
                { sub: 'Complementos' },
                { nota: 'Acrescenta catálogos extras aos que acompanham o aplicativo.' },
                { botoes: [{ id: 'pref-complementos', rotulo: 'Instalar complementos', arquivo: '.zip,application/zip', estilo: 'primario' }] },
                { msg: 'pref-complementos-msg' },
                { lista: { titulo: 'Complementos instalados', contagem: 'pref-complementos-count', lista: 'pref-complementos-list' } },
            ],
        },
        {
            id: 'medicoes', rotulo: 'Cálculos',
            blocos: [
                { nota: 'As configurações definem os sistemas de referência utilizados nas medições de áreas, comprimentos e buffers. A escolha do método e da projeção influencia a precisão e a natureza dos resultados.' },
                ...escolha('area', 'Área'),
                ...escolha('comprimento', 'Comprimento e perímetro'),
                ...escolhaBuffer(),
                { sub: 'Centroide' },
                { selecao: { id: 'med-centroide-funcao', rotulo: 'Função', opcoes: Object.entries(FUNCOES_CENTROIDE), padrao: MEDICAO_PADRAO.centroide.funcao } },
                { botoes: [{ id: 'med-restaurar', rotulo: 'Restaurar padrões', nome: 'Restaurar os padrões dos cálculos' }] },
            ],
        },
        {
            id: 'unidades', rotulo: 'Unidades',
            blocos: [
                { nota: 'Definem como coordenadas, áreas e comprimentos são apresentados no aplicativo.' },
                { par: { campos: [{ selecao: { id: 'pref-coordenadas', rotulo: 'Coordenadas geográficas', opcoes: [['decimal', 'Graus decimais (-7,123456°)'], ['gms', 'Graus, minutos e segundos (7°07\'24,44"S)']], padrao: 'decimal' } }, casas('coordenadas', 'das coordenadas', CASAS_PADRAO.decimal)] } },
                { par: { campos: [{ selecao: { id: 'pref-area', rotulo: 'Unidade da área', opcoes: [['ha', 'Hectares (ha)'], ['m2', 'Metros quadrados (m²)']], padrao: 'ha' } }, casas('area', 'da área', CASAS_PADRAO.area)] } },
                { par: { campos: [{ selecao: { id: 'pref-comprimento', rotulo: 'Unidade de comprimento', opcoes: [['auto', 'Automática (m; km a partir de 10 km)'], ['m', 'Metros (m)'], ['km', 'Quilômetros (km)']], padrao: 'auto' } }, casas('comprimento', 'do comprimento', CASAS_PADRAO.comprimento)] } },
            ],
        },
        {
            id: 'rotulos', rotulo: 'Rótulos',
            blocos: [
                { nota: 'Definem as medidas e identificações mostradas nos rótulos de cada tipo de feição. O tamanho da fonte é em pixels, de ' + FONTE_MIN + ' a ' + FONTE_MAX + '.' },
                { sub: 'Rótulos da feição' },
                { grade: { linhas: [[{ selecao: { id: 'rot-nome', rotulo: 'Nome', opcoes: Object.entries(NOME_FEICAO), padrao: 'camada' } }, { campo: fonte('nome', 'do nome', FONTES.nome) }]] } },
                { sub: 'Rótulos das medidas' },
                { grade: { titulos: ['Polígono', 'Tamanho da fonte'], linhas: [
                    medida('poligono', 'area', 'Área', 'da área do polígono'),
                    medida('poligono', 'perimetro', 'Perímetro', 'do perímetro do polígono'),
                    medida('poligono', 'segmento', 'Comprimento do segmento', 'do comprimento do segmento do polígono'),
                    medida('poligono', 'vertice', 'Nº do vértice', 'do nº do vértice do polígono'),
                ] } },
                { grade: { titulos: ['Linha', 'Tamanho da fonte'], linhas: [
                    medida('linha', 'total', 'Comprimento total', 'do comprimento total da linha'),
                    medida('linha', 'segmento', 'Comprimento do segmento', 'do comprimento do segmento da linha'),
                    medida('linha', 'vertice', 'Nº do vértice', 'do nº do vértice da linha'),
                ] } },
                { grade: { titulos: ['Ponto', 'Tamanho da fonte'], linhas: [
                    medida('ponto', 'numero', 'Nº do ponto', 'do nº do ponto'),
                    medida('ponto', 'coordenadas', 'Coordenadas geográficas', 'das coordenadas do ponto'),
                ] } },
            ],
        },
        {
            id: 'desenho', rotulo: 'Desenho',
            blocos: [
                { nota: 'Definem como as feições são traçadas e ajustadas na edição.' },
                { sub: 'Aderência' },
                { marcar: { id: 'des-aderencia', rotulo: 'Habilitar aderência' } },
                { nota: 'Ao traçar um ponto (também a linha de corte de Dividir feições) ou arrastar um vértice, ele adere ao vértice ou à borda mais próxima das feições da camada em edição.' },
                { marcar: { id: 'des-aderencia-gps', rotulo: 'Habilitar aderência à posição do GPS' } },
                { nota: `Com o GPS ligado, o ponto traçado ou o vértice arrastado perto da marca da sua posição fica na coordenada do GPS. Só vale com precisão de até ${PRECISAO_MAX} m e leitura dos últimos ${IDADE_MAX / 1000} segundos.` },
                { sub: 'Distância de toque' },
                { selecao: { id: 'des-distancia', rotulo: 'Distância de toque', opcoes: DISTANCIAS.map(d => [String(d), d + ' px' + (d === DESENHO_PADRAO.distancia ? ' (padrão)' : '')]), padrao: String(DESENHO_PADRAO.distancia) } },
                { nota: 'Até onde o toque ou o clique alcança um vértice, uma feição, o ponto de fechamento ou o ponto de aderência. Vale a partir da próxima abertura do aplicativo.' },
                { sub: 'Camada em edição' },
                { campo: { id: 'des-cor', rotulo: 'Cor da feição em edição', tipo: 'cor', attrs: { value: DESENHO_PADRAO.cor } } },
                { campo: { id: 'des-cor-selecao', rotulo: 'Cor da feição selecionada', tipo: 'cor', attrs: { value: DESENHO_PADRAO.corSelecao } } },
                { botoes: [{ id: 'des-restaurar', rotulo: 'Restaurar padrões', nome: 'Restaurar os padrões do desenho' }] },
            ],
        },
        {
            id: 'mapabase', rotulo: 'Mapa base',
            blocos: [
                { nota: 'Define o mapa de fundo exibido sob as camadas.' },
                { sub: 'Cadastrar mapa base' },
                { selecao: { id: 'settings-mapabase-tipo', rotulo: 'Tipo', opcoes: [['xyz', 'Servidor XYZ'], ['pmtiles', 'Arquivo PMTiles']], padrao: 'xyz' } },
                { campo: { id: 'settings-mapabase-nome', rotulo: 'Nome', dica: 'Ortofoto do município', max: 60 } },
                { campo: { id: 'settings-mapabase-url', rotulo: 'Endereço dos blocos (XYZ)', dica: 'https://servidor/{z}/{x}/{y}.png', max: 500, idCampo: 'settings-mapabase-url-campo' } },
                { campo: { id: 'settings-mapabase-arquivo-nome', rotulo: 'Arquivo', dica: 'Nenhum arquivo escolhido', max: 200, attrs: { readonly: '' }, idCampo: 'settings-mapabase-arquivo-campo', oculto: true } },
                { botoes: [{ id: 'settings-mapabase-arquivo', rotulo: 'Escolher arquivo', nome: 'Escolher o arquivo PMTiles (.pmtiles)', arquivo: '.pmtiles' }] },
                { campo: { id: 'settings-mapabase-credito', rotulo: 'Atribuição (crédito)', dica: '© Instituição', max: 120 } },
                { botoes: [{ id: 'settings-mapabase-add', rotulo: 'Adicionar', nome: 'Adicionar o mapa base e usá-lo', estilo: 'primario' }] },
                { msg: 'settings-mapabase-msg' },
                { lista: { titulo: 'Mapas base', contagem: 'settings-mapabase-count', lista: 'settings-mapabase-list' } },
                { sub: 'Uso sem internet' },
                { marcar: { id: 'settings-mapabase-cache', rotulo: 'Guardar os ladrilhos vistos' } },
                { selecao: { id: 'settings-mapabase-cache-mb', rotulo: 'Tamanho máximo', opcoes: TAMANHOS_CACHE.map(mb => [String(mb), mb < 1000 ? mb + ' MB' : mb / 1000 + ' GB']), padrao: '200', idCampo: 'settings-mapabase-cache-mb-campo' } },
                { botoes: [{ id: 'settings-mapabase-cache-limpar', rotulo: 'Limpar', nome: 'Apagar os ladrilhos guardados' }] },
                { msg: 'settings-mapabase-cache-msg' },
            ],
        },
        {
            id: 'rotas', rotulo: 'Rotas',
            blocos: [
                { nota: 'Permitem traçar rotas no próprio aparelho, sem internet, a partir de redes de ruas guardadas.' },
                { sub: 'Redes de ruas' },
                { botoes: [{ id: 'rotas-carregar', rotulo: 'Carregar rede (.efrb)', nome: 'Carregar uma rede de ruas (.efrb)', arquivo: '.efrb', estilo: 'primario' }] },
                { msg: 'rotas-msg' },
                { lista: { titulo: 'Redes guardadas', contagem: 'rotas-redes-count', lista: 'rotas-redes-list' } },
                { nota: 'Redes de ruas disponíveis na <a href="https://alexandreparente.github.io/emi-pwa/#rotas-offline" target="_blank" rel="noopener">página do EMIMap</a>.' },
                { sub: 'Endereços cadastrados' },
                { nota: 'Lugares com nome usados como origem ou destino das rotas.' },
                { campo: { id: 'rotas-endereco-nome', rotulo: 'Nome', dica: 'Casa', max: 60 } },
                { campo: { id: 'rotas-endereco-coord', rotulo: 'Latitude e longitude (graus decimais)', dica: '-7,115000, -34,861000', max: 60 } },
                { botoes: [{ id: 'rotas-endereco-gps', rotulo: 'Usar minha posição', nome: 'Preencher com a posição do GPS' }, { id: 'rotas-endereco-add', rotulo: 'Adicionar', nome: 'Cadastrar o endereço', estilo: 'primario' }] },
                { msg: 'rotas-enderecos-msg' },
                { lista: { titulo: 'Endereços', contagem: 'rotas-enderecos-count', lista: 'rotas-enderecos-list' } },
            ],
        },
    ],
});

import { montarConfiguracoes } from '#modulos/editores/configuracoes/montar.js';
import { METODOS, MEDICAO_PADRAO, PROJECOES_BUFFER, PROJECOES_DE, SISTEMAS } from '../../nucleo/geo/medicao.js';

/**
 * Abas da janela de Configurações do EMIMap: Geral (formato das coordenadas, unidades de área e de comprimento, Habilitar
 * dicas e complementos), Medições (método e projeção da área e do comprimento, projeção do buffer; ids med-<area|comprimento|buffer>-<metodo|sistema|projecao|def|msg>, o buffer só com projeção)
 * Rótulos (o que o botão Rotular medidas mostra em cada tipo de feição; ids rot-<tipo>-<opção>) e Mapa base (a lista dos
 * mapas base, com o que está em uso, e o cadastro de um novo; ids settings-mapabase-<nome|url|credito|add|msg|count|list>)
 * e Rotas (redes de ruas .efrb, ids rotas-<carregar|msg|redes-count|redes-list>, tratadas em pesquisa/redes.js; endereços
 * cadastrados, ids rotas-endereco-<nome|coord|gps|add> e rotas-enderecos-<msg|count|list>, nas preferências).
 * O HTML sai de editores/configuracoes/montar.js; o comportamento está em configuracoes-composicao.js (preferências) e em ui/complementos-aba.js.
 * Roda antes de main.js (app.html), para os elementos já existirem quando os módulos do app os procurarem.
 */
/** Blocos de uma medida da aba Medições: método, sistema geodésico (só no geodésico), projeção (só no planimétrico; o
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
    { nota: 'O buffer é calculado no plano da projeção escolhida. A azimutal equidistante, centrada em cada feição, mantém as distâncias a partir do centro; a UTM tem fator de escala de 0,9996 a 1,0010 dentro do fuso.' },
];

montarConfiguracoes({
    abas: [
        {
            id: 'geral', rotulo: 'Geral',
            blocos: [
                { sub: 'Exibição' },
                { selecao: { id: 'pref-coordenadas', rotulo: 'Coordenadas geográficas', opcoes: [['decimal', 'Graus decimais (-7,123456°)'], ['gms', 'Graus, minutos e segundos (7°07\'24,44"S)']], padrao: 'decimal' } },
                { selecao: { id: 'pref-area', rotulo: 'Unidade da área', opcoes: [['ha', 'Hectares (ha)'], ['m2', 'Metros quadrados (m²)']], padrao: 'ha' } },
                { selecao: { id: 'pref-comprimento', rotulo: 'Unidade de comprimento', opcoes: [['auto', 'Automática (m; km a partir de 10 km)'], ['m', 'Metros (m)'], ['km', 'Quilômetros (km)']], padrao: 'auto' } },
                { nota: 'Valem para as propriedades das feições, os rótulos de medidas, a lista de camadas e o rodapé, e ficam guardadas neste navegador. A exportação leva sempre graus decimais, a área em ha e m² e os comprimentos em m.' },
                { sub: 'Dicas' },
                { marcar: { id: 'pref-dicas', rotulo: 'Habilitar dicas' } },
                { nota: 'As dicas orientam o uso de cada ferramenta (por exemplo, "Trace a linha de corte atravessando o polígono"). Com a opção marcada, também aparece o nome de cada botão ao parar o mouse sobre ele, só em tela grande (no celular o nome dos botões não aparece). Vem desmarcada. Erros e avisos importantes aparecem sempre.' },
                { sub: 'Complementos' },
                { nota: 'Instala catálogos extras (por exemplo, mapas base), que se somam aos do aplicativo.' },
                { botoes: [{ id: 'pref-complementos', rotulo: 'Instalar complementos', arquivo: '.zip,application/zip', estilo: 'primario' }] },
                { msg: 'pref-complementos-msg' },
                { lista: { titulo: 'Complementos instalados', contagem: 'pref-complementos-count', lista: 'pref-complementos-list' } },
            ],
        },
        {
            id: 'medicoes', rotulo: 'Medições',
            blocos: [
                { nota: 'Como o aplicativo calcula a área, os comprimentos (perímetro, comprimento da linha, lados nos rótulos, trilha) e o buffer, sempre em metros (e m²). <strong>Geodésico / elipsoidal</strong>: a medida é feita no elipsoide do sistema geodésico escolhido, sem projeção. <strong>Planimétrico</strong>: as coordenadas vão para a projeção escolhida e a medida é feita no plano; o SIRGAS 2000 / Brasil Albers, de área igual, só serve para área. Padrão: área planimétrica em SIRGAS 2000 / Brasil Albers (EPSG:10857), comprimentos geodésicos em SIRGAS 2000 e buffer em SIRGAS 2000 / Azimutal Equidistante.' },
                ...escolha('area', 'Área'),
                ...escolha('comprimento', 'Comprimento e perímetro'),
                ...escolhaBuffer(),
                { botoes: [{ id: 'med-restaurar', rotulo: 'Restaurar padrões', nome: 'Restaurar os padrões das medições' }] },
                { nota: 'Vale para a tabela de atributos, as propriedades, os rótulos de medidas, a exportação e a trilha, e fica guardado neste navegador.' },
            ],
        },
        {
            id: 'rotulos', rotulo: 'Rótulos',
            blocos: [
                { nota: 'O que o botão <strong>Rotular medidas</strong> mostra no mapa, em cada tipo de feição. As unidades e o formato das coordenadas são os da aba Geral.' },
                { sub: 'Polígono' },
                { marcar: { id: 'rot-poligono-area', rotulo: 'Área' } },
                { marcar: { id: 'rot-poligono-perimetro', rotulo: 'Perímetro' } },
                { marcar: { id: 'rot-poligono-segmento', rotulo: 'Comprimento do segmento' } },
                { marcar: { id: 'rot-poligono-vertice', rotulo: 'Nº do vértice' } },
                { sub: 'Linha' },
                { marcar: { id: 'rot-linha-total', rotulo: 'Comprimento total' } },
                { marcar: { id: 'rot-linha-segmento', rotulo: 'Comprimento do segmento' } },
                { marcar: { id: 'rot-linha-vertice', rotulo: 'Nº do vértice' } },
                { sub: 'Ponto' },
                { marcar: { id: 'rot-ponto-numero', rotulo: 'Nº do ponto' } },
                { marcar: { id: 'rot-ponto-coordenadas', rotulo: 'Coordenadas geográficas' } },
            ],
        },
        {
            id: 'mapabase', rotulo: 'Mapa base',
            blocos: [
                { nota: 'Toque num mapa base da lista para usá-lo: o mapa troca na hora e a escolha fica guardada neste navegador. Os do aplicativo (com o cadeado) vêm com ele e com os complementos; os cadastrados se excluem pela lixeira. O mapa base precisa de internet.' },
                { lista: { titulo: 'Mapas base', contagem: 'settings-mapabase-count', lista: 'settings-mapabase-list' } },
                { sub: 'Cadastrar mapa base' },
                { campo: { id: 'settings-mapabase-nome', rotulo: 'Nome', dica: 'Ortofoto do município', max: 60 } },
                { campo: { id: 'settings-mapabase-url', rotulo: 'Endereço dos blocos (XYZ)', dica: 'https://servidor/{z}/{x}/{y}.png', max: 500 } },
                { campo: { id: 'settings-mapabase-credito', rotulo: 'Atribuição (crédito)', dica: '© Instituição', max: 120 } },
                { nota: 'Blocos XYZ de 256 px, em https, com {z}, {x} e {y} (e, se o servidor usar, {s}). O servidor precisa permitir acesso entre sites (CORS). Sem atribuição, o crédito é o nome do servidor.' },
                { botoes: [{ id: 'settings-mapabase-add', rotulo: 'Adicionar', nome: 'Adicionar o mapa base e usá-lo', estilo: 'primario' }] },
                { msg: 'settings-mapabase-msg' },
            ],
        },
        {
            id: 'rotas', rotulo: 'Rotas',
            blocos: [
                { nota: 'A rota é calculada no próprio aparelho, sem internet, sobre uma <strong>rede de ruas</strong> do OpenStreetMap (arquivo <strong>.efrb</strong>). Carregue o arquivo uma vez: ele fica guardado neste navegador. Para traçar a rota, use o seletor <strong>▾</strong> da barra de pesquisa, no topo do mapa.' },
                { sub: 'Redes de ruas' },
                { botoes: [{ id: 'rotas-carregar', rotulo: 'Carregar rede (.efrb)', nome: 'Carregar uma rede de ruas (.efrb)', arquivo: '.efrb', estilo: 'primario' }] },
                { msg: 'rotas-msg' },
                { lista: { titulo: 'Redes guardadas', contagem: 'rotas-redes-count', lista: 'rotas-redes-list' } },
                { nota: 'Baixe arquivos de rotas off-line na <a href="https://alexandreparente.github.io/emi-pwa/#rotas-offline" target="_blank" rel="noopener">página do EMImap</a> e instale-os em <strong>Carregar rede (.efrb)</strong>.' },
                { sub: 'Endereços cadastrados' },
                { nota: 'Lugares com nome (por exemplo, Casa, Sede, Ponto de apoio), oferecidos na Origem e no Destino da rota.' },
                { campo: { id: 'rotas-endereco-nome', rotulo: 'Nome', dica: 'Casa', max: 60 } },
                { campo: { id: 'rotas-endereco-coord', rotulo: 'Latitude e longitude (graus decimais)', dica: '-7,115000, -34,861000', max: 60 } },
                { botoes: [{ id: 'rotas-endereco-gps', rotulo: 'Usar minha posição', nome: 'Preencher com a posição do GPS' }, { id: 'rotas-endereco-add', rotulo: 'Adicionar', nome: 'Cadastrar o endereço', estilo: 'primario' }] },
                { msg: 'rotas-enderecos-msg' },
                { lista: { titulo: 'Endereços', contagem: 'rotas-enderecos-count', lista: 'rotas-enderecos-list' } },
            ],
        },
    ],
});

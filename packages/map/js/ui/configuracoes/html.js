import { montarConfiguracoes } from '../../editores/configuracoes/montar.js';
import { METODOS, MEDICAO_PADRAO, PROJECOES } from '../../nucleo/geo/medicao.js';

/**
 * Abas da janela de Configurações do EMIMap: Geral (formato das coordenadas, unidades de área e de comprimento e
 * complementos), Medições (método e projeção da área e do comprimento; ids med-<area|comprimento>-<metodo|projecao|def|msg>)
 * e Rótulos (o que o botão Rotular medidas mostra em cada tipo de feição; ids rot-<tipo>-<opção>).
 * O HTML sai de editores/configuracoes/montar.js; o comportamento está em app.js (preferências) e em ui/complementos.js.
 * Roda antes de main.js (app.html), para os elementos já existirem quando os módulos do app os procurarem.
 */
/** Blocos de uma medida da aba Medições: método, projeção (só no plano) e, em "Outra", o código EPSG ou a definição proj4 */
const escolha = (qual, titulo) => [
    { sub: titulo },
    { selecao: { id: `med-${qual}-metodo`, rotulo: 'Método', opcoes: Object.entries(METODOS), padrao: MEDICAO_PADRAO[qual].metodo } },
    { selecao: { id: `med-${qual}-projecao`, rotulo: 'Sistema de projeção', opcoes: Object.entries(PROJECOES), padrao: MEDICAO_PADRAO[qual].projecao, idCampo: `med-${qual}-projecao-campo` } },
    { campo: { id: `med-${qual}-def`, rotulo: 'Código EPSG ou definição proj4', dica: 'EPSG:31984 ou +proj=…', max: 500, idCampo: `med-${qual}-def-campo`, oculto: true } },
    { msg: `med-${qual}-msg` },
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
                { nota: 'Como o aplicativo calcula a área e os comprimentos (perímetro, comprimento da linha, lados nos rótulos, trilha). <strong>Plano</strong>: as coordenadas vão para a projeção escolhida e a medida é feita no plano. <strong>Elipsoidal</strong>: a medida é feita no elipsoide GRS80 (o do SIRGAS 2000), sem projeção. Padrão: área plana em Albers do Brasil (IBGE) e comprimentos elipsoidais.' },
                ...escolha('area', 'Área'),
                ...escolha('comprimento', 'Comprimento e perímetro'),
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
    ],
});

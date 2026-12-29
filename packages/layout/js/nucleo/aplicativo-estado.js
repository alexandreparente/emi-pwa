import { bus } from '#nucleo/util/bus.js';
import { MEDIDAS_PADRAO } from './medidas-opcoes.js';
/**
 * Estado do aplicativo e barramento de eventos (mesmo desenho do EMIPhoto: `state`, `bus`, `requestRefresh`).
 *
 * O que muda ao longo do uso fica neste único objeto. O `main.js` o entrega aos módulos de cada seção
 * (parâmetro `st`) e pede o redesenho do papel por `requestRefresh()`.
 */
export const state = {
    /** Catálogo de modelos, modelo ativo, escala, tema */
    modelos: [], modelosOficiais: [], modelo: null, modeloId: '', escala: 0, tema: 'minimalista-pb',
    arquivos: [], ordem: [], municipiosVisivel: true, estiloFixas: {}, malhaMapa: null, dados: [], dadosOficiais: [], titulo: '', timbre: '', cabecalho: 'primeira',
    norte: null, dadosAuto: { centroide: false, municipio: false }, titulosBloco: {}, fontesLista: [], escalaModelo: 'alternada', escalasGraficas: { lista: [], padrao: 'alternada' }, escalaSubdiv: 0, compressao: 'medium', reamostragem: 'vizinho', dicas: false, escalas: [], respList: [], respLocal: '', respData: '', logos: [], logoPending: null, fonteStacOficiais: [], composicoesOficiais: [], rampasCores: [], bandasEquivalentes: {}, legendasOficiais: [], fontesOficiais: [], 
    /** Método de cálculo e unidades das medidas (Configurações > Cálculos e Unidades; nucleo/medidas-opcoes.js) */
    medidas: MEDIDAS_PADRAO,
    /** Centro escolhido dos mapas: { [id do bloco, ou '*' para todos]: { centro, base } } (ui/ajuste-mapa.js, layout/compute.js) */
    enquadramentos: {},
    /** Ao mover um mapa, os outros vão junto? */
    mapasJuntos: true,
    imagens: [], notas: {}, doc: null, agora: null,
    stac: { fonteId: '', fontes: [], colecoes: [], resultados: [] }
};

export { bus };

/** Pede o redesenho do relatório (agrupado e com atraso curto; ver `agendar` em main.js) */
export function requestRefresh() {
    bus.emit('refresh');
}

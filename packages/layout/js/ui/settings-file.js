/** Arquivo de definições (.json): grava o necessário para refazer o layout. */
import { describeLogos } from '#modulos/logotipos/logo.js';
import { describeEscala } from './escala.js';
import { describeDecoracoes } from './decoracoes.js';
import { describeLegendaColunas } from './legenda-colunas.js';
import { describeNorte } from '../norte/norte.js';
import { describeTema } from './aparencia.js';
import { descreverCamada } from '../nucleo/camadas/modelo-camada.js';
import { limparEstilos } from '../nucleo/camadas/estilo-fixas.js';
import { state } from '../nucleo/aplicativo-estado.js';

export function coletar() {
    return {
        app: 'emilayout',
        modeloId: state.modeloId, escala: state.escala || 0, enquadramentos: state.enquadramentos, mapasJuntos: state.mapasJuntos, escalas: state.escalas, medidas: state.medidas, ...describeTema(),
        dados: state.dados, titulo: state.titulo, timbre: state.timbre, cabecalho: state.cabecalho,
        respList: state.respList, respLocal: state.respLocal, respData: state.respData, logos: describeLogos(state.logos || []), ...describeEscala(state), ...describeDecoracoes(state), ...describeLegendaColunas(state), norte: describeNorte(state.norte), dadosAuto: state.dadosAuto, titulosBloco: state.titulosBloco || {}, fontesLista: state.fontesLista || [], arquivos: state.arquivos.map(descreverCamada), ordemCamadas: state.ordem || [], municipiosVisivel: state.municipiosVisivel !== false, estiloFixas: limparEstilos(state.estiloFixas),
        colecoes: state.stac.colecoes, notas: state.notas || {},
        // a lista inteira, na ordem do card (a posição decide o mapa); arquivos locais não vão para o .json
        imagens: state.imagens.filter(v => v && (v.item || v.provider)).map(v => v.tipo === 'xyz' ? { tipo: 'xyz', providerId: v.provider.id } : { tipo: 'stac', item: v.item, fonteId: v.fonteId, ...(v.ligada ? { ligada: v.ligada } : {}) })
    };
}

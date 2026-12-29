import { MEDICAO_PADRAO, sanearMedicao } from '#nucleo/geo/medicao.js';
import { sanearUnidades, unidadesPadrao } from '#nucleo/geo/unidades.js';

/**
 * Medidas do layout (state.medidas; Configurações > Cálculos e Unidades): o método de cálculo e as unidades, no formato e com o
 * cálculo do EMIMap (#nucleo/geo/medicao.js e unidades.js). Só o formato inicial das coordenadas é outro: graus, minutos e segundos.
 *   { medicao, coordenadas, area, comprimento, casas }
 */
const COORDENADAS = 'gms';

export const MEDIDAS_PADRAO = Object.freeze({ ...unidadesPadrao(COORDENADAS), medicao: MEDICAO_PADRAO });

/** Só valores conhecidos; o resto volta ao padrão */
export const sanearMedidas = (raw) => ({ ...sanearUnidades(raw, COORDENADAS), medicao: sanearMedicao(raw && raw.medicao) });

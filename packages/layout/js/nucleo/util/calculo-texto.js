import { MEDICAO_PADRAO } from '#nucleo/geo/medicao.js';

/**
 * O método de cálculo na folha (bloco Dados cartográficos, abaixo do sistema do mapa), conforme Configurações > Cálculos: sempre o da
 * área e, se a carta tem linhas e o método não é o padrão (geodésico, SIRGAS 2000), o do comprimento. Puro.
 */
const ALBERS = 'Projeção Cônica Equivalente de Albers';
const SISTEMAS = { sirgas2000: 'SIRGAS 2000', wgs84: 'WGS 84' };

function metodo(e) {
    if (e.metodo === 'elipsoidal') return 'Geodésico, ' + SISTEMAS[e.sistema];
    if (e.projecao === 'albers') return ALBERS;
    if (e.projecao === 'utm') return 'Projeção UTM, SIRGAS 2000';
    const codigo = /^(?:epsg:)?(\d{4,6})$/i.exec(e.def);
    return codigo ? 'Projeção EPSG:' + codigo[1] : 'Projeção personalizada';
}

/** @returns {string[]} linhas, ex.: ['Cálculo de Área Projeção Cônica Equivalente de Albers'] */
export function linhasDoCalculo(medicao, temLinhas) {
    const c = metodo(medicao.comprimento);
    return ['Cálculo de Área ' + metodo(medicao.area), ...(temLinhas && c !== metodo(MEDICAO_PADRAO.comprimento) ? ['Cálculo de Comprimento ' + c] : [])];
}

/** Referência do modelo sem a linha fixa do cálculo, que os modelos criados pelo usuário até a 0.6 podem ter guardado */
export const semLinhaDeCalculo = (referencia) => referencia.split('\n').filter(l => l.trim() !== 'Cálculo de Área ' + ALBERS).join('\n');

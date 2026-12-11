import { scaleBarSvg, modeloEscala } from '../nucleo/render/escala-svg.js';
import { ESCALAS, DEFAULT_ESCALA_ID } from '../catalogos/escalas-graficas.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Modelo de escala gráfica do card Decorações do Mapa (a seta de norte está em js/norte/).
 * - state.escalaModelo: id de um modelo de itens/escalas/escalas.json (desenho da unidade; o desenho completo está em render/escala-svg.js);
 * - state.escalaSubdiv: subdivisões da primeira unidade, à esquerda (0 a 10).
 * Entra no arquivo de definições e vale para o bloco Escala do modelo de layout.
 */

let onChange = () => {};

function atualizar() {
    $('escala-modelo').value = state.escalaModelo;
    refreshSelect($('escala-modelo'));
    $('escala-subdiv').value = state.escalaSubdiv;
    $('escala-previa').innerHTML = scaleBarSvg(50000, 40, modeloEscala(state.escalasGraficas, state.escalaModelo), state.escalaSubdiv);
}

const commit = () => { atualizar(); onChange(); };

/** Descrição para o arquivo de definições */
export const describeEscala = (s) => ({ escalaModelo: s.escalaModelo, escalaSubdiv: s.escalaSubdiv });
const subdivValida = (v) => Math.max(0, Math.min(10, Math.round(Number(v)) || 0));

/** Restaura o modelo de escala a partir das definições (valor desconhecido volta ao padrão) */
export function restoreEscala(j) {
    state.escalaModelo = ESCALAS.some(e => e.id === (j && j.escalaModelo)) ? j.escalaModelo : DEFAULT_ESCALA_ID;
    state.escalaSubdiv = subdivValida(j && j.escalaSubdiv);
    atualizar();
}

/** `state` é o objeto de estado do app; `change` é chamado a cada alteração */
export function initEscala(change) {
    onChange = change;
    state.escalaModelo = ESCALAS.some(e => e.id === state.escalaModelo) ? state.escalaModelo : DEFAULT_ESCALA_ID;
    $('escala-modelo').innerHTML = ESCALAS.map(e => `<option value="${e.id}">${e.name}</option>`).join('');
    $('escala-modelo').addEventListener('change', () => { state.escalaModelo = $('escala-modelo').value; commit(); });
    $('escala-subdiv').addEventListener('change', () => { state.escalaSubdiv = subdivValida($('escala-subdiv').value); commit(); });
    atualizar();
}

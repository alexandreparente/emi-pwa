import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { GRADES, MOLDURAS, GRADE_PADRAO, MOLDURA_PADRAO, gradeDe, molduraDe } from '../nucleo/render/moldura.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Decorações do mapa (card 8): tipo de grade e de moldura dos blocos Mapa e, se marcado, também dos blocos
 * Mapa de localização. Valores em state.grade, state.moldura e state.decorarLocalizacao; entram no arquivo de definições.
 * Sem a marcação, a localização mantém o desenho simples (sem grade, tiques internos curtos).
 */
let onChange = () => {};

function atualizar() {
    $('deco-grade').value = state.grade; refreshSelect($('deco-grade'));
    $('deco-moldura').value = state.moldura; refreshSelect($('deco-moldura'));
    $('deco-localizacao').checked = !!state.decorarLocalizacao;
}
const commit = () => { atualizar(); onChange(); };

export const describeDecoracoes = (s) => ({ grade: s.grade, moldura: s.moldura, decorarLocalizacao: !!s.decorarLocalizacao });

/** Restaura a partir das definições (valor desconhecido volta ao padrão) */
export function restoreDecoracoes(j) {
    state.grade = gradeDe(j && j.grade); state.moldura = molduraDe(j && j.moldura); state.decorarLocalizacao = !!(j && j.decorarLocalizacao);
    atualizar();
}

export function initDecoracoes(change) {
    onChange = change;
    state.grade = gradeDe(state.grade); state.moldura = molduraDe(state.moldura); state.decorarLocalizacao = !!state.decorarLocalizacao;
    $('deco-grade').innerHTML = GRADES.map(([v, r]) => `<option value="${v}">${r}${v === GRADE_PADRAO ? ' (padrão)' : ''}</option>`).join('');
    $('deco-moldura').innerHTML = MOLDURAS.map(([v, r]) => `<option value="${v}">${r}${v === MOLDURA_PADRAO ? ' (padrão)' : ''}</option>`).join('');
    $('deco-grade').addEventListener('change', () => { state.grade = $('deco-grade').value; commit(); });
    $('deco-moldura').addEventListener('change', () => { state.moldura = $('deco-moldura').value; commit(); });
    $('deco-localizacao').addEventListener('change', () => { state.decorarLocalizacao = $('deco-localizacao').checked; commit(); });
    atualizar();
}

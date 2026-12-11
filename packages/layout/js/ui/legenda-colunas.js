import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Nº de colunas da legenda (card 1). O valor inicial vem do bloco Legenda do modelo (props.colunas);
 * state.legendaColunas é null enquanto o usuário não mexe e guarda a substituição só depois da escolha.
 * Escolher de novo o valor do modelo desfaz a substituição. Sem bloco Legenda no modelo ou sem dados vetoriais carregados, o campo fica desabilitado.
 */
const COLUNAS = [1, 2, 3, 4];
let onChange = () => {};

const blocoLegenda = () => ((state.modelo && state.modelo.blocos) || []).find(b => b.tipo === 'legenda');

/** Colunas que o modelo define para a legenda */
export function colunasDoModelo(modelo) {
    const b = ((modelo && modelo.blocos) || []).find(x => x.tipo === 'legenda');
    return b ? Math.min(4, Math.max(1, Math.round(Number((b.props || {}).colunas) || 1))) : 0;
}

/** Colunas em uso: a escolha do usuário, se houver, senão a do bloco */
export const colunasEmUso = (st, b) => st.legendaColunas ?? Math.min(4, Math.max(1, Math.round(Number((b.props || {}).colunas) || 1)));

export function atualizarLegendaColunas() {
    const sel = $('legenda-colunas'), b = blocoLegenda();
    sel.disabled = !b || !state.doc;
    sel.value = String(b ? colunasEmUso(state, b) : '');
    refreshSelect(sel);
    $('legenda-colunas-modelo').textContent = b ? `Modelo: ${colunasDoModelo(state.modelo)} coluna(s).` : 'O modelo selecionado não tem bloco Legenda.';
}

export const describeLegendaColunas = (s) => ({ legendaColunas: s.legendaColunas ?? null });

/** Restaura a partir das definições: só 1 a 4; qualquer outra coisa é "sem substituição" */
export function restoreLegendaColunas(j) {
    state.legendaColunas = COLUNAS.includes(j && j.legendaColunas) ? j.legendaColunas : null;
    atualizarLegendaColunas();
}

export function initLegendaColunas(change) {
    onChange = change;
    state.legendaColunas = state.legendaColunas ?? null;
    $('legenda-colunas').innerHTML = COLUNAS.map(n => `<option value="${n}">${n}</option>`).join('');
    $('legenda-colunas').addEventListener('change', () => {
        const n = Number($('legenda-colunas').value);
        state.legendaColunas = n === colunasDoModelo(state.modelo) ? null : n;
        atualizarLegendaColunas(); onChange();
    });
    atualizarLegendaColunas();
}

import { PADROES } from '#nucleo/vector/estilo-camada.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { esc } from '../nucleo/util/texto.js';

/**
 * Controle que o editor da camada (card 1) e a aba Legendas das Configurações têm em comum:
 * o seletor de padrão, que depende do tipo de geometria.
 */

/** Preenche o <select> com os padrões do tipo ('poligono' | 'linha' | 'ponto') e escolhe `valor` (ou o primeiro) */
export function opcoesPadrao(select, tipo, valor) {
    const ops = PADROES[tipo] || [];
    select.innerHTML = ops.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join('');
    select.value = ops.some(([k]) => k === valor) ? valor : (ops[0] ? ops[0][0] : '');
    refreshSelect(select);
}

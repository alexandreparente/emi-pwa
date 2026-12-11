import { blocosDo, rotuloBloco } from '../nucleo/layout/model.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { esc } from '../nucleo/util/texto.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Card "10. Notas do Mapa": o seletor escolhe um bloco Notas do layout e a área de texto edita o texto dele
 * (state.notas[idDoBloco]). O card fica inativo quando o modelo não tem nenhum bloco Notas (data-requer-bloco="notas").
 * @param {object} o { agendar }
 */
export function initNotas({ agendar }) {
    state.notas = state.notas || {};
    let ultima = null;

    /** Recarrega o seletor com os blocos Notas do modelo, mantendo a escolha quando ainda existe */
    function atualizar() {
        const blocos = state.modelo ? blocosDo(state.modelo, 'notas') : [], sel = $('notas-bloco'), atual = sel.value;
        const chave = blocos.map(b => b.id + '\u0000' + rotuloBloco(b)).join('\u0001');
        if (chave === ultima) return;   // nada mudou: não mexe no campo enquanto o usuário digita
        ultima = chave;
        sel.innerHTML = blocos.length ? blocos.map(b => `<option value="${esc(b.id)}">${esc(rotuloBloco(b))}</option>`).join('') : '<option value="">O modelo não tem bloco Notas</option>';
        sel.value = blocos.some(b => b.id === atual) ? atual : (blocos[0] ? blocos[0].id : '');
        refreshSelect(sel);
        mostrar();
    }

    /** Põe no campo o texto do bloco escolhido */
    function mostrar() {
        const id = $('notas-bloco').value, t = $('notas-texto');
        t.disabled = !id;
        t.value = id ? state.notas[id] || '' : '';
    }

    $('notas-bloco').addEventListener('change', mostrar);
    $('notas-texto').addEventListener('input', () => {
        const id = $('notas-bloco').value; if (!id) return;
        const v = $('notas-texto').value;
        if (v.trim()) state.notas[id] = v; else delete state.notas[id];
        agendar();
    });
    return { atualizar, mostrar, recarregar: () => { ultima = null; atualizar(); } };
}

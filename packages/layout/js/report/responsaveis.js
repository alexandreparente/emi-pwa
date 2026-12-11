import { resizeCombobox } from '#interface/componentes/govbr-ds-mod/combobox/combobox.js';
import { cleanRole } from '../persistencia/itens-usuario.js';
import { setDateField } from '#interface/componentes/govbr-ds-mod/datetimepicker/datetimepicker.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Responsáveis (cartão Responsável, porte do EMIPhoto): lista state.respList = [{ name, role }], na ordem do documento,
 * mais o local (state.respLocal) e a data (state.respData, dd/mm/aaaa) da linha "Local, DD de MMMM de AAAA".
 */
let change = () => {};

export function renderRespList() {
    const list = $('resp-list');
    $('resp-count-label').textContent = 'Responsáveis (' + state.respList.length + ')';
    $('resp-clear').disabled = !state.respList.length;
    list.innerHTML = '';
    if (!state.respList.length) { list.innerHTML = '<div class="queue-empty-msg">Nenhum responsável adicionado.</div>'; return; }
    const move = (from, to) => {
        if (to < 0 || to >= state.respList.length) return;
        const [r] = state.respList.splice(from, 1);
        state.respList.splice(to, 0, r);
        renderRespList(); change();
    };
    state.respList.forEach((r, i) => {
        const item = document.createElement('div');
        item.className = 'br-item queue-item';
        const nm = document.createElement('span');
        nm.className = 'queue-item-name';
        nm.textContent = (i + 1) + '. ' + r.name + (r.role ? ' — ' + r.role.replace(/\n/g, ' / ') : '');
        nm.title = nm.textContent;
        const actions = document.createElement('span');
        actions.className = 'queue-item-actions';
        const mk = (icon, title, fn, cls) => {
            const b = document.createElement('span');
            b.className = cls;
            b.innerHTML = iconeHtml(icon);
            b.title = title;
            b.onclick = (e) => { e.stopPropagation(); fn(); };
            return b;
        };
        actions.appendChild(mk('chevron-up', 'Mover para cima', () => move(i, i - 1), 'queue-item-move'));
        actions.appendChild(mk('chevron-down', 'Mover para baixo', () => move(i, i + 1), 'queue-item-move'));
        actions.appendChild(mk('trash-can', 'Remover responsável', () => { state.respList.splice(i, 1); renderRespList(); change(); }, 'queue-item-remove'));
        item.append(nm, actions);
        list.appendChild(item);
    });
}

function addResponsible() {
    const nameEl = $('resp-name'), roleEl = $('resp-role');
    const name = nameEl.value.trim();
    if (!name) { showToast('Informe o nome do responsável.', 2800, 'aviso'); nameEl.focus(); return; }
    state.respList.push({ name, role: cleanRole(roleEl.value) });
    nameEl.value = ''; roleEl.value = '';
    resizeCombobox(roleEl);
    nameEl.focus();
    renderRespList(); change();
}

/** Restaura local, data e lista a partir das definições */
export function restoreResp(j) {
    state.respList = Array.isArray(j.respList) ? j.respList.filter(r => r && r.name).map(r => ({ name: String(r.name), role: cleanRole(r.role) })) : [];
    state.respLocal = j.respLocal || ''; state.respData = j.respData || '';
    $('resp-place').value = state.respLocal;
    setDateField($('resp-date'), null); $('resp-date').value = state.respData;
    $('resp-date').dispatchEvent(new Event('change'));
    renderRespList();
}

export function initResponsaveis(onChange) {
    change = onChange;
    state.respList = state.respList || [];
    $('resp-add').addEventListener('click', addResponsible);
    ['resp-name', 'resp-role'].forEach(id => $(id).addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addResponsible(); }
    }));
    $('resp-clear').addEventListener('click', () => { state.respList = []; renderRespList(); change(); });
    ['input', 'change'].forEach(t => $('resp-date').addEventListener(t, () => { state.respData = $('resp-date').value; change(); }));
    $('resp-place').addEventListener('input', () => { state.respLocal = $('resp-place').value; change(); });
    const t = new Date();
    setDateField($('resp-date'), { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() });
    state.respData = $('resp-date').value;
    renderRespList();
}

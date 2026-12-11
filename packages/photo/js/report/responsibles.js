import { resizeCombobox } from '#interface/componentes/govbr-ds-mod/combobox/combobox.js';
import { requestRefresh, state } from '../nucleo/aplicativo-estado.js';
import { cleanRole } from '../persistencia/itens-usuario.js';
import { parseDate } from '#nucleo/util/data.js';
import { setDateField } from '#interface/componentes/govbr-ds-mod/datetimepicker/datetimepicker.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';

/** Linha da última página: "Localização, DD de MMMM de AAAA" (formato de data fixo) */
export function respDateText() {
    const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    const parsed = parseDate(document.getElementById('resp-date').value);   // dd/mm/aaaa
    const place = document.getElementById('resp-place').value.trim();
    let date = '';
    if (parsed) date = String(parsed.d).padStart(2, '0') + ' de ' + MESES[parsed.m - 1] + ' de ' + parsed.y;
    return [place, date].filter(Boolean).join(', ');
}

export function renderRespList() {
    const list = document.getElementById('resp-list');
    document.getElementById('resp-count-label').textContent = 'Responsáveis (' + state.respList.length + ')';
    document.getElementById('resp-clear').disabled = !state.respList.length;
    list.innerHTML = '';
    if (!state.respList.length) { list.innerHTML = '<div class="queue-empty-msg">Nenhum responsável adicionado.</div>'; return; }
    const move = (from, to) => {
        if (to < 0 || to >= state.respList.length) return;
        const [r] = state.respList.splice(from, 1);
        state.respList.splice(to, 0, r);
        renderRespList();
        requestRefresh();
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
        const mk = (icon, title, fn) => {
            const b = document.createElement('span');
            b.className = 'queue-item-move';
            b.innerHTML = iconeHtml(icon);
            b.title = title;
            b.onclick = (e) => { e.stopPropagation(); fn(); };
            return b;
        };
        actions.appendChild(mk('chevron-up', 'Mover para cima', () => move(i, i - 1)));
        actions.appendChild(mk('chevron-down', 'Mover para baixo', () => move(i, i + 1)));
        const rm = document.createElement('span');
        rm.className = 'queue-item-remove';
        rm.innerHTML = iconeHtml('trash-can');
        rm.title = 'Remover responsável';
        rm.onclick = (e) => { e.stopPropagation(); state.respList.splice(i, 1); renderRespList(); requestRefresh(); };
        actions.appendChild(rm);
        item.appendChild(nm);
        item.appendChild(actions);
        list.appendChild(item);
    });
}

function addResponsible() {
    const nameEl = document.getElementById('resp-name'), roleEl = document.getElementById('resp-role');
    const name = nameEl.value.trim();
    if (!name) { showToast('Informe o nome do responsável.', 2800, 'aviso'); nameEl.focus(); return; }
    state.respList.push({ name, role: cleanRole(roleEl.value) });
    nameEl.value = '';
    roleEl.value = '';
    resizeCombobox(roleEl);
    nameEl.focus();
    renderRespList();
    requestRefresh();
}

export function initResponsibles() {
    document.getElementById('resp-add').addEventListener('click', addResponsible);
    ['resp-name', 'resp-role'].forEach(id => document.getElementById(id).addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addResponsible(); }   // Shift+Enter: outra linha do cargo
    }));
    document.getElementById('resp-clear').addEventListener('click', () => { state.respList = []; renderRespList(); requestRefresh(); });
    ['input', 'change'].forEach(type => document.getElementById('resp-date').addEventListener(type, requestRefresh));
    document.getElementById('resp-place').addEventListener('input', requestRefresh);
    const t = new Date();
    setDateField(document.getElementById('resp-date'), { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() });
    renderRespList();
}

import { setComboboxOptions } from '#interface/componentes/govbr-ds-mod/combobox/combobox.js';
import { semAcento } from '../nucleo/util/texto.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Fontes de dados cartográficos (card 9): lista state.fontesLista = [texto], na ordem do documento. Uma fonte vale para o
 * layout todo (não é de uma camada): "IBGE" informado uma vez serve a várias camadas. Vai para o bloco "Fontes".
 */
const MAX = 200;
let change = () => {}, sugestoes = () => [];
const chave = semAcento;
export const limparFonte = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, MAX);

/** Lista sem textos vazios nem repetidos (sem acento e caixa) */
export function fontesValidas(lista) {
    const vistos = new Set();
    return (Array.isArray(lista) ? lista : []).map(limparFonte).filter(f => f && !vistos.has(chave(f)) && vistos.add(chave(f)));
}

/** Sugestões do campo: as cadastradas (aplicativo e Configurações) que ainda não estão na lista */
export function atualizarSugestoesFontes() {
    const ja = new Set(state.fontesLista.map(chave));
    setComboboxOptions($('fonte-texto'), sugestoes().filter(f => !ja.has(chave(f))));
}

export function renderFontes() {
    const list = $('fonte-list'), n = state.fontesLista.length;
    $('fonte-count-label').textContent = 'Fontes (' + n + ')';
    $('fonte-limpar').disabled = !n;
    list.innerHTML = '';
    if (!n) { list.innerHTML = '<div class="queue-empty-msg">Nenhuma fonte adicionada.</div>'; atualizarSugestoesFontes(); return; }
    const move = (from, to) => {
        if (to < 0 || to >= state.fontesLista.length) return;
        const [r] = state.fontesLista.splice(from, 1); state.fontesLista.splice(to, 0, r);
        renderFontes(); change();
    };
    state.fontesLista.forEach((f, i) => {
        const item = document.createElement('div'); item.className = 'br-item queue-item';
        const nm = document.createElement('span'); nm.className = 'queue-item-name'; nm.textContent = f; nm.title = f;
        const actions = document.createElement('span'); actions.className = 'queue-item-actions';
        const mk = (icon, title, fn, cls) => {
            const b = document.createElement('span'); b.className = cls; b.innerHTML = iconeHtml(icon); b.title = title;
            b.onclick = (e) => { e.stopPropagation(); fn(); }; return b;
        };
        actions.append(mk('chevron-up', 'Mover para cima', () => move(i, i - 1), 'queue-item-move'),
            mk('chevron-down', 'Mover para baixo', () => move(i, i + 1), 'queue-item-move'),
            mk('trash-can', 'Remover fonte', () => { state.fontesLista.splice(i, 1); renderFontes(); change(); }, 'queue-item-remove'));
        item.append(nm, actions); list.appendChild(item);
    });
    atualizarSugestoesFontes();
}

function adicionar() {
    const el = $('fonte-texto'), f = limparFonte(el.value);
    if (!f) { showToast('Informe a fonte dos dados cartográficos.', 2800, 'aviso'); el.focus(); return; }
    if (state.fontesLista.some(x => chave(x) === chave(f))) { showToast('Essa fonte já está na lista.', 2800, 'aviso'); el.value = ''; return; }
    state.fontesLista.push(f); el.value = ''; el.focus();
    renderFontes(); change();
}

/** Restaura das definições */
export function restoreFontes(j) {
    state.fontesLista = fontesValidas(j.fontesLista);
    renderFontes();
}

export function initFontes(onChange, sugerir) {
    change = onChange; sugestoes = sugerir;
    state.fontesLista = state.fontesLista || [];
    $('fonte-add').addEventListener('click', adicionar);
    $('fonte-texto').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } });
    $('fonte-limpar').addEventListener('click', () => { state.fontesLista = []; renderFontes(); change(); });
    renderFontes();
}

import { addItem, userCatalog } from '../persistencia/itens-usuario.js';
import { bus } from '#nucleo/util/bus.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { loadThemes, syncUserThemes, temaPadraoOficial } from '../catalogos/temas.js';
import { padroesDe } from '../persistencia/padroes.js';
import { validateThemeCss } from '#nucleo/tema/theme-css.js';
import { MODELO } from '../nucleo/tema/campos-tema.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Card 2 (Estilo Visual e Cores): escolha do tema. As cores, as formas dos títulos e das tabelas, os
 * preenchimentos e a marca d'água de cada tema ficam no CSS dele (itens/temas/ ou Configurações > Temas).
 */
const select = () => document.getElementById('tema');

export async function initTemas(agendar) {
    const sel = select();
    sel.addEventListener('change', () => {
        state.tema = sel.value;
        agendar();
        const opt = sel.selectedOptions[0];
        showToast('Tema "' + (opt ? opt.textContent : sel.value) + '" selecionado.', 2800, 'sucesso');
    });
    await loadThemes();
    syncUserThemes();
    const pad = padroesDe('themes', [temaPadraoOficial()]).find(id => [...sel.options].some(o => o.value === id));
    if (pad) { sel.value = pad; refreshSelect(sel); }
    state.tema = sel.value || state.tema;
    bus.on('user-catalog-change', () => { if (syncUserThemes()) { state.tema = sel.value; agendar(); } });
    agendar();
}

/** Dados do tema em uso para o arquivo de definições (o CSS vai junto se o tema for do usuário) */
export function describeTema() {
    const t = userCatalog().themes.find(x => x.id === state.tema);
    return { tema: state.tema, temaUsuario: t ? { id: t.id, name: t.name, css: t.css } : null };
}

/** Restaura o tema de um arquivo de definições; um tema do usuário que falta é recriado a partir do CSS salvo */
export async function restoreTema(j) {
    const sel = select();
    const u = j && j.temaUsuario;
    if (u && typeof u.css === 'string' && !userCatalog().themes.some(t => t.id === u.id) && ![...sel.options].some(o => o.value === u.id)) {
        const tested = validateThemeCss(u.css, MODELO.obrigatorias);
        if (tested.ok && tested.id === u.id) {
            try { await addItem('themes', { id: u.id, name: String(u.name || u.id), css: u.css }); syncUserThemes(); }
            catch (err) { showToast('Não foi possível recriar o tema "' + u.name + '": ' + err.message, 5000, 'erro'); }
        }
    }
    const id = j && j.tema;
    if (id && [...sel.options].some(o => o.value === id)) sel.value = id;
    state.tema = sel.value || state.tema;
    refreshSelect(sel);
}

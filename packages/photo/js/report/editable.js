import { rpPages } from '../ui/elementos.js';

/**
 * Textos editados pelo usuário diretamente nas páginas do relatório: guarda das edições e
 * ligação dos elementos editáveis. As edições são gravadas no arquivo de definições (ver ui/definicoes.js).
 */
/** Descrição de cada foto, em HTML (chave: fileKey da foto) */
export const descEdits = new Map();
/** Títulos de seção/mapa, em texto (chave: título original da seção ou '__overview') */
export const titleEdits = new Map();
/** Legendas de mapa, em HTML (chave: 'ov' ou 'sec:' + título da seção) */
export const mapCapEdits = new Map();

export function clearAllEdits() {
    descEdits.clear();
    titleEdits.clear();
    mapCapEdits.clear();
}

/** Título de uma linha, editável; a edição vale para todas as páginas da mesma seção */
export function setupEditableTitle(el, key, original) {
    el.textContent = titleEdits.has(key) ? titleEdits.get(key) : original;
    el.contentEditable = 'true';
    el.spellcheck = false;
    el.dataset.tkey = key;
    el.addEventListener('input', () => {
        const t = el.textContent;
        titleEdits.set(key, t);
        rpPages.querySelectorAll('[data-tkey]').forEach(o => { if (o !== el && o.dataset.tkey === key) o.textContent = t; });
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
    el.addEventListener('paste', (e) => {
        e.preventDefault();
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s*\n\s*/g, ' '));
    });
}

/** Legenda de mapa editável, como a descrição das fotos */
export function setupEditableCaption(el, key, defaultLines) {
    el.classList.add('rp-cap');
    el.contentEditable = 'true';
    el.spellcheck = false;
    if (mapCapEdits.has(key)) {
        el.innerHTML = mapCapEdits.get(key);
    } else {
        defaultLines.forEach(t => { const row = document.createElement('div'); row.textContent = t; el.appendChild(row); });
    }
    el.addEventListener('input', () => mapCapEdits.set(key, el.innerHTML));
    el.addEventListener('paste', (e) => {
        e.preventDefault();
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    });
}

/**
 * Opções condicionais: um elemento com data-show-when="id1 id2" só aparece quando pelo menos
 * um dos itens indicados está ativo. Cada item é:
 *   - "id": um checkbox marcado;
 *   - "id=valor": um <select> com esse valor escolhido (por exemplo, "map-base=custom").
 * Os valores continuam existindo e sendo lidos enquanto o elemento está oculto; só a exibição muda.
 */

/** Separa "id" ou "id=valor" */
function parseTerm(term) {
    const i = term.indexOf('=');
    return i === -1 ? { id: term, value: null } : { id: term.slice(0, i), value: term.slice(i + 1) };
}

/** O item está ativo? */
function isActive({ id, value }) {
    const el = document.getElementById(id);
    if (!el) return false;
    return value === null ? el.checked : el.value === value;
}

const termsOf = (el) => el.dataset.showWhen.split(/\s+/).filter(Boolean).map(parseTerm);

/** Mostra ou oculta cada elemento condicional conforme o estado atual dos controles */
function syncConditional() {
    document.querySelectorAll('[data-show-when]').forEach(el => {
        el.hidden = !termsOf(el).some(isActive);
    });
}

/** Liga os controles aos elementos que dependem deles */
export function initConditional() {
    const ids = new Set();
    document.querySelectorAll('[data-show-when]').forEach(el => termsOf(el).forEach(t => ids.add(t.id)));
    ids.forEach(id => {
        const control = document.getElementById(id);
        if (!control) return;
        control.addEventListener('change', syncConditional);
        control.addEventListener('input', syncConditional);
    });
    syncConditional();
}

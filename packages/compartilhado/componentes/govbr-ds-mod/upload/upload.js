/**
 * Botões de upload (.drop-btn): acessíveis pelo teclado.
 *
 * O <input type="file"> do botão fica oculto (hidden), então o <label> não recebe foco com Tab. Aqui o rótulo vira
 * um botão focável (role="button") que abre o seletor de arquivos com Enter ou Espaço; o contorno tracejado de
 * foco está em upload.css (.drop-btn:focus-visible). Quando o campo de arquivo está desabilitado (por ele ou por
 * um <fieldset disabled>), o botão sai da ordem do Tab e não abre o seletor.
 */

const inativo = (label) => {
    const input = label.querySelector('input[type="file"]');
    return !input || input.matches(':disabled');
};

/** Ajusta o foco (tabindex) e aria-disabled de cada botão ao estado do campo de arquivo */
function syncUploadButtons(root) {
    root.querySelectorAll('label.drop-btn').forEach((label) => {
        const off = inativo(label);
        label.tabIndex = off ? -1 : 0;
        label.setAttribute('aria-disabled', String(off));
    });
}

/** Torna focáveis os botões de upload e acompanha as mudanças de `disabled` */
export function initUploadButtons(root = document) {
    root.querySelectorAll('label.drop-btn').forEach((label) => {
        if (label.dataset.teclado) return;
        label.dataset.teclado = 'sim';
        label.setAttribute('role', 'button');
        label.addEventListener('keydown', (e) => {
            if (e.target !== label || (e.key !== 'Enter' && e.key !== ' ')) return;
            e.preventDefault();
            if (inativo(label)) return;
            label.querySelector('input[type="file"]').click();
        });
    });
    syncUploadButtons(root);
    // o <fieldset disabled> da barra lateral é ligado e desligado conforme há fotos na fila
    new MutationObserver(() => syncUploadButtons(root))
        .observe(root.body || root, { attributes: true, attributeFilter: ['disabled'], subtree: true });
}

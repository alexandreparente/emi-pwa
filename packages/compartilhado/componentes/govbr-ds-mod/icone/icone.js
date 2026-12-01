/**
 * Ícones em SVG do Font Awesome Free (ver componentes/govbr-ds-mod/icone/icone.css). Nomes disponíveis: as classes
 * `.icone-nome` desse CSS (por exemplo "xmark", "caret-up", "caret-down").
 */

/** HTML de um ícone (decorativo: o botão ou o texto ao lado dá o nome acessível) */
export function iconeHtml(name) {
    return '<span class="icone icone-' + name + '" aria-hidden="true"></span>';
}

/** Elemento de um ícone */
export function iconeEl(name) {
    const el = document.createElement('span');
    el.className = 'icone icone-' + name;
    el.setAttribute('aria-hidden', 'true');
    return el;
}

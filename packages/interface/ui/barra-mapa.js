/**
 * Barra flutuante do ajuste de um mapa na pré-visualização (EMIPhoto e EMILayout): embaixo, no meio, com botões só de ícone.
 * O desenho está em css/viewer.css (.mapa-barra).
 */

/** Botão da barra: ícone, texto (dica e nome acessível) e ação */
export function botaoDaBarra(icone, texto, acao) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toolbar-btn';
    b.title = texto;
    b.setAttribute('aria-label', texto);
    const i = document.createElement('span');
    i.className = 'icone icone-' + icone;
    i.setAttribute('aria-hidden', 'true');
    b.appendChild(i);
    b.addEventListener('click', acao);
    return b;
}

/** Põe a barra, com os botões dados, sobre a pré-visualização */
export function abrirBarraDoMapa(...botoes) {
    const barra = document.createElement('div');
    barra.className = 'viewport-toolbar barra-flutuante mapa-barra';
    barra.setAttribute('role', 'toolbar');
    barra.setAttribute('aria-label', 'Ajuste do mapa');
    barra.append(...botoes);
    document.querySelector('.preview-workspace').appendChild(barra);
    return barra;
}

/**
 * Seletor de cor no padrão visual do GovBR-DS.
 *
 * O Gov.br DS não tem um componente de cor; este usa o <input type="color"> do navegador (que abre o seletor
 * do sistema) com a altura, a borda e o raio dos campos compactos (`.br-input.small`). Estilo em cor.css.
 *
 * Marcação: <input type="color" class="br-cor" aria-label="...">   (ou criarCor(), abaixo)
 */

/**
 * Cria um seletor de cor.
 * @param {{valor?: string, rotulo?: string, id?: string}} [o] `valor` '#rrggbb'; `rotulo` é o nome acessível
 * @returns {HTMLInputElement}
 */
export function criarCor({ valor = '#000000', rotulo = '', id = '' } = {}) {
    const i = document.createElement('input');
    i.type = 'color'; i.className = 'br-cor'; i.value = valor;
    if (rotulo) i.setAttribute('aria-label', rotulo);
    if (id) i.id = id;
    return i;
}

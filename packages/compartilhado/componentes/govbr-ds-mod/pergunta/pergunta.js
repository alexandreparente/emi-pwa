/**
 * Pergunta rápida: uma janela pequena (<dialog> com br-modal do GovBR-DS, no estilo das de Ajuda e Configurações), por cima
 * da janela que a abriu. Esc e o × respondem null.
 *
 *   const r = await perguntar({ titulo: 'Complemento instalado', texto: 'Atualizar agora?',
 *       botoes: [{ valor: 'depois', rotulo: 'Depois' }, { valor: 'agora', rotulo: 'Atualizar agora', primario: true }] });
 *
 * Recebe: o título, o texto e os botões (o primário recebe o foco). Devolve: Promise com o `valor` do botão clicado, ou null.
 */
function el(tag, attrs = {}, ...filhos) {
    const e = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
    e.append(...filhos);
    return e;
}

export function perguntar({ titulo, texto, botoes }) {
    const id = 'pergunta-' + Date.now();
    const fechar = el('button', { class: 'br-button close circle', type: 'button', 'aria-label': 'Fechar' }, el('span', { class: 'icone icone-xmark', 'aria-hidden': 'true' }));
    const acoes = botoes.map(b => Object.assign(el('button', { class: 'br-button ' + (b.primario ? 'primary' : 'secondary') + ' small', type: 'button' }, b.rotulo), { valor: b.valor }));
    const dlg = el('dialog', { class: 'help-dialog pergunta-dialog', 'aria-labelledby': id },
        el('div', { class: 'br-modal' },
            el('div', { class: 'br-modal-header' }, el('h2', { class: 'modal-title', id }, titulo), fechar),
            el('div', { class: 'br-modal-body' }, el('p', { class: 'pergunta-texto' }, texto)),
            el('div', { class: 'br-modal-footer justify-content-end' }, ...acoes)));
    document.body.append(dlg);
    return new Promise(resolve => {
        let resposta = null;
        dlg.addEventListener('close', () => { dlg.remove(); resolve(resposta); });
        acoes.forEach(b => b.addEventListener('click', () => { resposta = b.valor; dlg.close(); }));
        fechar.addEventListener('click', () => dlg.close());
        dlg.showModal();
        (acoes.find((b, i) => botoes[i].primario) || acoes[0]).focus();
    });
}

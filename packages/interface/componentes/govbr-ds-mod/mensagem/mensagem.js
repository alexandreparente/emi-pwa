/* Mensagens fixas na tela no padrão do GovBR-DS (F2c C18): o br-message (bloco com fundo claro e ícone) e o feedback
   (linha curta sob um campo ou formulário, fundo forte e texto branco). Os 4 tipos são os do aviso flutuante (toast.js).
   O conjunto de ícones do projeto (vendor/icons) não tem o circle-xmark do DS: o erro usa o triangle-exclamation */

export const TIPOS = {
    info: { classe: 'info', icone: 'circle-info' },
    sucesso: { classe: 'success', icone: 'circle-check' },
    aviso: { classe: 'warning', icone: 'triangle-exclamation' },
    erro: { classe: 'danger', icone: 'triangle-exclamation' },
};
const CLASSES = Object.values(TIPOS).map(t => t.classe);

function icone(nome) {
    const s = document.createElement('span');
    s.className = 'icone icone-' + nome; s.setAttribute('aria-hidden', 'true');
    return s;
}

/**
 * Cria uma mensagem em bloco (br-message do DS).
 * Recebe: o conteúdo (texto, ou lista de textos e nós, como um <strong>), o tipo ('info', 'sucesso', 'aviso' ou 'erro')
 * e classes extras (marcas para o código e os testes, como 'aviso'). O erro é anunciado na hora (role="alert").
 * Devolve: o elemento <div class="br-message …">.
 */
export function criarMensagem(conteudo, tipo = 'info', classes = '') {
    const t = TIPOS[tipo] || TIPOS.info;
    const el = document.createElement('div');
    el.className = ('br-message ' + t.classe + ' ' + classes).trim();
    el.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
    const ic = document.createElement('div'); ic.className = 'icon'; ic.append(icone(t.icone));
    const ct = document.createElement('div'); ct.className = 'content';
    const corpo = document.createElement('span'); corpo.className = 'message-body';
    corpo.append(...[].concat(conteudo));
    ct.append(corpo); el.append(ic, ct);
    return el;
}

/**
 * Mostra uma mensagem em linha (feedback do DS) num elemento que já existe na tela; texto vazio esconde o elemento.
 * Recebe: o elemento, o conteúdo (texto, ou lista de textos e nós) e o tipo ('erro' por padrão). Devolve: nada.
 */
export function definirFeedback(el, conteudo, tipo = 'erro') {
    const vazio = conteudo == null || conteudo === '' || (Array.isArray(conteudo) && !conteudo.length);
    if (vazio) { el.replaceChildren(); el.hidden = true; return; }   // só esconde: o tipo e o papel ficam os da próxima mensagem
    const t = TIPOS[tipo] || TIPOS.erro;
    el.classList.remove('report-info', 'is-error', ...CLASSES);
    el.classList.add('feedback', t.classe);
    if (tipo === 'erro') el.setAttribute('role', 'alert');
    else if (el.getAttribute('role') === 'alert') el.setAttribute('role', 'status');
    const txt = document.createElement('span');
    txt.append(...[].concat(conteudo));
    el.replaceChildren(icone(t.icone), txt);
    el.hidden = false;
}

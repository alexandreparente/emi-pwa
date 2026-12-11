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
/** Tempo na tela das mensagens em linha que não são erro (o mesmo do toast; decisão da responsável, 11/12/2026) */
const DURACAO = 3000;
const timers = new WeakMap();

/** Botão X de uma mensagem de erro (o erro só sai quando a pessoa fecha ou quando outra mensagem o troca) */
function botaoFechar(aoFechar) {
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'br-button circle small mensagem-fechar'; x.setAttribute('aria-label', 'Fechar mensagem');
    x.innerHTML = '<span aria-hidden="true" class="icone icone-xmark"></span>';
    x.addEventListener('click', (e) => { e.stopPropagation(); aoFechar(); });
    return x;
}

function icone(nome) {
    const s = document.createElement('span');
    s.className = 'icone icone-' + nome; s.setAttribute('aria-hidden', 'true');
    return s;
}

/**
 * Cria uma mensagem em bloco (br-message do DS).
 * Recebe: o conteúdo (texto, ou lista de textos e nós, como um <strong>), o tipo ('info', 'sucesso', 'aviso' ou 'erro')
 * e classes extras (marcas para o código e os testes, como 'aviso'). O erro é anunciado na hora (role="alert") e tem
 * o X, que o tira da tela. Os demais ficam: o bloco mostra um estado (aviso sobre a camada, conteúdo que não cabe), e
 * quem o cria o tira quando o estado muda.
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
    if (tipo === 'erro') el.append(botaoFechar(() => el.remove()));
    return el;
}

/**
 * Mostra uma mensagem em linha (feedback do DS) num elemento que já existe na tela; texto vazio esconde o elemento.
 * Recebe: o elemento, o conteúdo (texto, ou lista de textos e nós) e o tipo ('erro' por padrão). O erro fica até o X
 * ou a próxima mensagem; os demais somem sozinhos em DURACAO. Devolve: nada.
 */
export function definirFeedback(el, conteudo, tipo = 'erro') {
    const vazio = conteudo == null || conteudo === '' || (Array.isArray(conteudo) && !conteudo.length);
    clearTimeout(timers.get(el));
    if (vazio) { el.replaceChildren(); el.hidden = true; return; }   // só esconde: o tipo e o papel ficam os da próxima mensagem
    const t = TIPOS[tipo] || TIPOS.erro;
    el.classList.remove('report-info', 'is-error', ...CLASSES);
    el.classList.add('feedback', t.classe);
    if (tipo === 'erro') el.setAttribute('role', 'alert');
    else if (el.getAttribute('role') === 'alert') el.setAttribute('role', 'status');
    const txt = document.createElement('span');
    txt.append(...[].concat(conteudo));
    el.replaceChildren(icone(t.icone), txt);
    if (tipo === 'erro') el.append(botaoFechar(() => definirFeedback(el, '')));
    else timers.set(el, setTimeout(() => definirFeedback(el, ''), DURACAO));
    el.hidden = false;
}

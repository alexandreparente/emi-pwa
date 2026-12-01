/**
 * Janela de confirmação com os botões "Sim" e "Não" (<dialog id="confirm-dialog">, no app.html), no mesmo estilo
 * das janelas de Ajuda e de Configurações. Fica por cima da janela que a abriu (camada superior do <dialog>).
 * Esc, o × e o botão "Não" respondem "não".
 */

/** Resposta da pergunta em andamento (função que resolve a Promise), ou null */
let pending = null;

/** Fecha a janela e entrega a resposta a quem perguntou */
function answer(yes) {
    const resolve = pending;
    pending = null;
    const dlg = document.getElementById('confirm-dialog');
    if (dlg.open) dlg.close();
    if (resolve) resolve(yes);
}

/**
 * Pergunta ao usuário e espera a resposta.
 * @param {(string|Node)[]} parts Texto da pergunta: textos e/ou elementos (ex.: o nome do item em <strong>)
 * @returns {Promise<boolean>} true se o usuário clicou em "Sim"
 */
export function confirmDialog(...parts) {
    if (pending) answer(false);   // uma pergunta nova encerra a anterior
    const dlg = document.getElementById('confirm-dialog');
    document.getElementById('confirm-message').replaceChildren(...parts);
    return new Promise(resolve => {
        pending = resolve;
        dlg.showModal();
        document.getElementById('confirm-yes').focus();
    });
}

/** Liga os botões da janela de confirmação */
export function initConfirm() {
    const dlg = document.getElementById('confirm-dialog');
    document.getElementById('confirm-yes').addEventListener('click', () => answer(true));
    document.getElementById('confirm-no').addEventListener('click', () => answer(false));
    document.getElementById('confirm-close').addEventListener('click', () => answer(false));
    dlg.addEventListener('close', () => answer(false));   // Esc fecha o <dialog> sem passar pelos botões
}

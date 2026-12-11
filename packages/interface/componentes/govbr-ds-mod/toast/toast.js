import { TIPOS } from '../mensagem/mensagem.js';

let timer = 0;
/** Tempo na tela dos avisos que não são erro (decisão da responsável, 11/12/2026): o mesmo para todos */
export const DURACAO = 3000;

function fechar() {
    const el = document.getElementById('toast');
    clearTimeout(timer);
    el.classList.remove('show');
}

/**
 * Notificação (br-message flutuante do GovBR-DS; F2c C13).
 * Recebe: o texto e o tipo: 'info' (padrão, azul), 'sucesso' (verde: confirmação), 'aviso'
 * (amarelo: cautela) ou 'erro' (vermelho). O erro fica na tela até ser fechado (botão X) ou trocado por outra
 * notificação, e é anunciado na hora pelo leitor de tela (role="alert"); os demais somem sozinhos em DURACAO (role="status").
 * Só o X recebe cliques: o que está embaixo continua respondendo. A posição, a largura e o tamanho do texto vêm dos
 * tokens --ui-toast-* (css/tokens.css; cada app pode mudá-los em tokens-app.css). Devolve: nada.
 */
export function showToast(msg, tipo = 'info') {
    let el = document.getElementById('toast');
    const t = TIPOS[tipo] || TIPOS.info, erro = tipo === 'erro';
    // o leitor de tela não relê a mudança de papel de uma região que já existe: quando o papel muda, entra um elemento
    // novo, já com o papel certo (o X é criado de novo abaixo)
    const papel = erro ? 'alert' : 'status';
    if (el.getAttribute('role') !== papel) {
        const novo = el.cloneNode(true);
        novo.querySelector('.toast-fechar')?.remove();
        novo.setAttribute('role', papel); novo.setAttribute('aria-live', erro ? 'assertive' : 'polite');
        el.replaceWith(novo); el = novo;
    }
    // com uma janela (dialog modal) aberta, o resto da página fica inerte: o aviso vai para dentro dela, para ser lido e
    // para o X responder; sem janela, volta ao body
    const pai = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
    if (el.parentNode !== pai) pai.append(el);
    Object.values(TIPOS).forEach(v => el.classList.toggle(v.classe, v === t));
    const icone = el.querySelector('.icon .icone');
    if (icone) icone.className = 'icone icone-' + t.icone;
    el.querySelector('.message-body').textContent = msg;
    let x = el.querySelector('.toast-fechar');
    if (!x) {
        x = document.createElement('button');
        x.type = 'button'; x.className = 'br-button circle small toast-fechar'; x.setAttribute('aria-label', 'Fechar mensagem');
        x.innerHTML = '<span aria-hidden="true" class="icone icone-xmark"></span>';
        x.addEventListener('click', fechar);
        el.append(x);
    }
    x.hidden = !erro;
    el.classList.add('show');
    clearTimeout(timer);
    if (!erro) timer = setTimeout(() => el.classList.remove('show'), DURACAO);
}

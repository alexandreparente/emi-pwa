let timer = 0;

/* tipo → variante do br-message (GovBR-DS) e ícone. O conjunto de ícones do projeto (vendor/icons) não tem o
   circle-xmark do DS: o erro usa o triangle-exclamation, como antes */
const TIPOS = {
    info: { classe: 'info', icone: 'circle-info' },
    sucesso: { classe: 'success', icone: 'circle-check' },
    aviso: { classe: 'warning', icone: 'triangle-exclamation' },
    erro: { classe: 'danger', icone: 'triangle-exclamation' },
};

function fechar() {
    const el = document.getElementById('toast');
    clearTimeout(timer);
    el.classList.remove('show');
}

/**
 * Notificação (br-message flutuante do GovBR-DS; F2c C13).
 * Recebe: o texto, o tempo na tela (ms) e o tipo: 'info' (padrão, azul), 'sucesso' (verde: confirmação), 'aviso'
 * (amarelo: cautela) ou 'erro' (vermelho). O erro fica na tela até ser fechado (botão X) ou trocado por outra
 * notificação, e é anunciado na hora pelo leitor de tela (role="alert"); os demais somem sozinhos (role="status").
 * Só o X recebe cliques: o que está embaixo continua respondendo. A posição, a largura e o tamanho do texto vêm dos
 * tokens --ui-toast-* (css/tokens.css; cada app pode mudá-los em tokens-app.css). Devolve: nada.
 */
export function showToast(msg, ms = 2800, tipo = 'info') {
    const el = document.getElementById('toast');
    const t = TIPOS[tipo] || TIPOS.info, erro = tipo === 'erro';
    // o papel muda antes do texto, para o leitor de tela anunciar o novo conteúdo com a urgência certa
    el.setAttribute('role', erro ? 'alert' : 'status');
    el.setAttribute('aria-live', erro ? 'assertive' : 'polite');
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
    if (!erro) timer = setTimeout(() => el.classList.remove('show'), ms);
}

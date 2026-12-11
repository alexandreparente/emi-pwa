let timer = 0;
/**
 * Notificação temporária (br-message flutuante, sem receber cliques).
 * Recebe: o texto, o tempo na tela (ms) e o tipo: 'info' (padrão) ou 'erro' (vermelho, com o ícone de alerta).
 * A posição, a largura e o tamanho do texto vêm dos tokens --ui-toast-* (css/tokens.css; cada app pode mudá-los em
 * tokens-app.css). Devolve: nada.
 */
export function showToast(msg, ms = 2800, tipo = 'info') {
    const el = document.getElementById('toast');
    const erro = tipo === 'erro';
    el.querySelector('.message-title').textContent = msg;
    el.classList.toggle('danger', erro);
    el.classList.toggle('info', !erro);
    const icone = el.querySelector('.icon .icone');
    if (icone) { icone.classList.toggle('icone-triangle-exclamation', erro); icone.classList.toggle('icone-circle-info', !erro); }
    el.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('show'), ms);
}

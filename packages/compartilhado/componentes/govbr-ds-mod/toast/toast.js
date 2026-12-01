let timer = 0;
/** Notificação temporária (br-message flutuante) */
export function showToast(msg, ms = 2800) {
    const el = document.getElementById('toast');
    el.querySelector('.message-title').textContent = msg;
    el.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('show'), ms);
}

/**
 * Instalação como aplicativo (PWA): registra o service worker (sw.js, na raiz do aplicativo), que guarda os arquivos para
 * abrir sem internet. Sem suporte no navegador ou fora de HTTPS/localhost, não faz nada.
 * Recebe: nada. Devolve: nada (erros de registro vão só para o console: o aplicativo funciona sem o service worker).
 */
export function registrarServiceWorker() {
    if (!('serviceWorker' in navigator) || !globalThis.isSecureContext) return;
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service worker não registrado:', e.message));
}

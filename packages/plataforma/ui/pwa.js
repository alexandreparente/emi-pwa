import { listarComplementos } from '../persistencia/complementos-instalados.js';

/**
 * Instalação como aplicativo (PWA): registra o service worker (sw.js, na raiz do aplicativo), que guarda os arquivos para
 * abrir sem internet e entrega os complementos instalados. Sem suporte no navegador ou fora de HTTPS/localhost, não faz nada.
 * Página aberta sem o service worker (recarga forçada, Ctrl+Shift+R) e com complementos instalados: recarrega uma vez, para os
 * catálogos virem com eles.
 * Recebe: nada. Devolve: nada (erros de registro vão só para o console: o aplicativo funciona sem o service worker).
 */
const MARCA = 'emi-recarga-complementos';

export function registrarServiceWorker() {
    if (!('serviceWorker' in navigator) || !globalThis.isSecureContext) return;
    navigator.serviceWorker.register('sw.js', { type: 'module' }).catch(e => console.warn('Service worker não registrado:', e.message));
    if (navigator.serviceWorker.controller) { sessionStorage.removeItem(MARCA); return; }
    listarComplementos().then(async (lista) => {
        if (!lista.length || sessionStorage.getItem(MARCA)) return;
        sessionStorage.setItem(MARCA, '1');
        await navigator.serviceWorker.ready;
        location.reload();
    }).catch(() => {});
}

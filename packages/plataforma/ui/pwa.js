import { listarComplementos } from '../persistencia/complementos-instalados.js';

/**
 * Instalação como aplicativo (PWA): registra o service worker (sw.js, na raiz do aplicativo), que guarda os arquivos para
 * abrir sem internet e entrega os complementos instalados. Na primeira visita, o registro espera a página abrir: a instalação
 * baixa o aplicativo inteiro e não disputa a rede com a abertura. Sem suporte no navegador ou fora de HTTPS/localhost, não faz nada.
 * Página aberta sem o service worker (recarga forçada, Ctrl+Shift+R) e com complementos instalados: recarrega uma vez, para os
 * catálogos virem com eles.
 * Recebe: nada. Devolve: nada (erros de registro vão só para o console: o aplicativo funciona sem o service worker).
 */
const MARCA = 'emi-recarga-complementos';
const ESPERA = 3000;   // ms depois da carga da página, na primeira visita

async function registrar() {
    if (!navigator.serviceWorker.controller) {
        if (document.readyState !== 'complete') await new Promise(r => addEventListener('load', r, { once: true }));
        await new Promise(r => setTimeout(r, ESPERA));
    }
    // updateViaCache: a lista de arquivos importada pelo sw.js também é conferida com o servidor, não com o cache HTTP
    await navigator.serviceWorker.register('sw.js', { type: 'module', updateViaCache: 'none' });
}

export function registrarServiceWorker() {
    if (!('serviceWorker' in navigator) || !globalThis.isSecureContext) return;
    registrar().catch(e => console.warn('Service worker não registrado:', e.message));
    if (navigator.serviceWorker.controller) { sessionStorage.removeItem(MARCA); return; }
    listarComplementos().then(async (lista) => {
        if (!lista.length || sessionStorage.getItem(MARCA)) return;
        sessionStorage.setItem(MARCA, '1');
        await navigator.serviceWorker.ready;
        location.reload();
    }).catch(() => {});
}

/**
 * Service worker do aplicativo (EMILayout ou EMIPhoto: fica na raiz de cada um e vale só para ele).
 * Rede primeiro, cópia em cache como reserva: online, o aplicativo sempre usa a versão publicada; offline, abre com os
 * arquivos da última visita. Só guarda arquivos do próprio site (GET); mapas, STAC e outros servidores passam direto.
 * Recebe: os pedidos da página. Devolve: a resposta da rede ou, sem rede, a do cache.
 */
const CACHE = 'emi-' + new URL(self.registration.scope).pathname;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
    e.respondWith((async () => {
        const cache = await caches.open(CACHE);
        try {
            const resp = await fetch(req);
            if (resp.ok) await cache.put(req, resp.clone());
            return resp;
        } catch (err) {
            const guardada = await cache.match(req, { ignoreSearch: true });
            if (guardada) return guardada;
            throw err;
        }
    })());
});

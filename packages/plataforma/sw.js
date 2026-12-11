import { somarJson } from './nucleo/util/somar-json.js';

/**
 * Service worker do aplicativo (EMILayout ou EMIPhoto: fica na raiz de cada um e vale só para ele; registrado como módulo).
 * Rede primeiro, cópia em cache como reserva: online, o aplicativo sempre usa a versão publicada (o pedido à rede vai com
 * cache 'no-cache': o navegador confere com o servidor e não usa a cópia HTTP de até 10 min do GitHub Pages, para uma
 * correção chegar ao celular na abertura seguinte); offline, abre com os arquivos da última visita. Só guarda arquivos do próprio site (GET); mapas, STAC e outros servidores passam direto.
 * Complementos (Configurações > Geral, persistencia/complementos-instalados.js), guardados como itens_addons/<nome>/: num pedido a itens/,
 * as listas .json do aplicativo e as dos complementos são somadas (somar-json.js); um .svg ou .css que o aplicativo não
 * tem vem do primeiro complemento (em ordem alfabética) que o tiver. Nada do aplicativo é substituído.
 * Recebe: os pedidos da página. Devolve: a resposta da rede (somada aos complementos) ou, sem rede, a do cache.
 */
const ESCOPO = self.registration.scope;
const CACHE = 'emi-' + new URL(ESCOPO).pathname;
const COMPLEMENTOS = 'emi-complementos';   // o mesmo nome em persistencia/complementos-instalados.js
const ITENS = new URL('itens/', ESCOPO).href;
const ADDONS = new URL('itens_addons/', ESCOPO).href;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/** Rede primeiro; sem rede, a cópia guardada */
async function doSite(req) {
    const cache = await caches.open(CACHE);
    try {
        const resp = await fetch(req, { cache: 'no-cache' });
        if (resp.ok) await cache.put(req, resp.clone());
        return resp;
    } catch (err) {
        const guardada = await cache.match(req, { ignoreSearch: true });
        if (guardada) return guardada;
        throw err;
    }
}

/** Arquivo de itens/: o do aplicativo somado aos dos complementos instalados */
async function comComplementos(req) {
    const rel = req.url.slice(ITENS.length).split(/[?#]/)[0];
    const cache = await caches.open(COMPLEMENTOS);
    const nomes = [...new Set((await cache.keys()).map(r => r.url).filter(u => u.startsWith(ADDONS)).map(u => u.slice(ADDONS.length).split('/')[0]))].sort();
    const extras = (await Promise.all(nomes.map(n => cache.match(ADDONS + n + '/' + rel)))).filter(Boolean);
    if (!extras.length) return doSite(req);
    let base = null;
    try { base = await doSite(req); } catch { /* sem rede e sem cópia: valem só os complementos */ }
    if (!rel.endsWith('.json')) return base && base.ok ? base : extras[0];
    let oficial = null;
    if (base && base.ok) { try { oficial = await base.json(); } catch { oficial = null; } }
    const somado = somarJson(oficial, await Promise.all(extras.map(r => r.json().catch(() => null))).then(l => l.filter(x => x !== null)));
    return new Response(JSON.stringify(somado), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
    e.respondWith(req.url.startsWith(ITENS) ? comComplementos(req) : doSite(req));
});

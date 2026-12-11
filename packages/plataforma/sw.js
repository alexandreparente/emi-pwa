import { somarJson } from './nucleo/util/somar-json.js';

/**
 * Service worker do aplicativo (EMILayout ou EMIPhoto: fica na raiz de cada um e vale só para ele; registrado como módulo).
 * Rede primeiro, cópia em cache como reserva: online, o aplicativo sempre usa a versão publicada (o pedido à rede vai com
 * cache 'no-cache': o navegador confere com o servidor e não usa a cópia HTTP de até 10 min do GitHub Pages, para uma
 * correção chegar ao celular na abertura seguinte); offline, abre com os arquivos da última visita.
 * Rede muito lenta (D7, docs/relatorios/F0-medida-sw.md): se a página (app.html) não chega em LIMITE ms e há cópia dela,
 * a abertura inteira usa a cópia (trava de versão: nenhum arquivo dessa abertura vem da rede, para não misturar a versão
 * nova com a guardada); a rede continua em segundo plano e atualiza a cópia para a abertura seguinte. Se a página chega
 * a tempo, os demais arquivos esperam a rede, como antes. Na primeira visita não há cópia: nada muda. Só guarda arquivos do próprio site (GET); mapas, STAC e outros servidores passam direto.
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

const LIMITE = 2500;              // ms de espera pela página antes de abrir com a cópia (D7)
const comCopia = new Set();       // aberturas (ids de cliente) que usam a cópia inteira: a trava de versão

const espera = (ms) => new Promise(r => setTimeout(r, ms));

/** Pede à rede e guarda a resposta boa na cópia */
async function daRede(req, cache) {
    const resp = await fetch(req, { cache: 'no-cache' });
    if (resp.ok) await cache.put(req, resp.clone());
    return resp;
}

/**
 * Rede primeiro; sem rede, a cópia guardada; rede lenta na página, a cópia na abertura inteira (D7).
 * Recebe: o evento fetch e o pedido (o do evento, por padrão). Devolve: a resposta.
 */
async function doSite(e, req = e.request) {
    const cache = await caches.open(CACHE);
    const navegacao = req.mode === 'navigate';
    if (!navegacao && comCopia.has(e.clientId)) {
        const guardada = await cache.match(req, { ignoreSearch: true });
        if (guardada) { e.waitUntil(daRede(req, cache).catch(() => {})); return guardada; }
    }
    const rede = daRede(req, cache);
    if (navegacao) {
        const guardada = await cache.match(req, { ignoreSearch: true });
        if (guardada) {
            const r = await Promise.race([rede.then(resp => ({ resp }), () => ({ erro: true })), espera(LIMITE).then(() => null)]);
            if (r && r.resp) return r.resp;
            if (!r) { comCopia.add(e.resultingClientId); e.waitUntil(rede.catch(() => {})); }
            return guardada;
        }
    }
    try {
        return await rede;
    } catch (err) {
        const guardada = await cache.match(req, { ignoreSearch: true });
        if (guardada) return guardada;
        throw err;
    }
}

/** Arquivo de itens/: o do aplicativo somado aos dos complementos instalados */
async function comComplementos(e) {
    const req = e.request;
    const rel = req.url.slice(ITENS.length).split(/[?#]/)[0];
    const cache = await caches.open(COMPLEMENTOS);
    const nomes = [...new Set((await cache.keys()).map(r => r.url).filter(u => u.startsWith(ADDONS)).map(u => u.slice(ADDONS.length).split('/')[0]))].sort();
    const extras = (await Promise.all(nomes.map(n => cache.match(ADDONS + n + '/' + rel)))).filter(Boolean);
    if (!extras.length) return doSite(e);
    let base = null;
    try { base = await doSite(e); } catch { /* sem rede e sem cópia: valem só os complementos */ }
    if (!rel.endsWith('.json')) return base && base.ok ? base : extras[0];
    let oficial = null;
    if (base && base.ok) { try { oficial = await base.json(); } catch { oficial = null; } }
    const somado = somarJson(oficial, await Promise.all(extras.map(r => r.json().catch(() => null))).then(l => l.filter(x => x !== null)));
    return new Response(JSON.stringify(somado), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
    e.respondWith(req.url.startsWith(ITENS) ? comComplementos(e) : doSite(e));
});

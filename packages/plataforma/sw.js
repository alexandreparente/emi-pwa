import { somarJson } from './base/nucleo/util/somar-json.js';
import { ARQUIVOS } from './arquivos-do-app.js';   // gerado na montagem (scripts/montar.mjs): { caminho: 'sha256-…' }

/**
 * Service worker do aplicativo (EMILayout, EMIPhoto ou EMIMap: fica na raiz de cada um e vale só para ele; registrado como módulo).
 * Rede primeiro, cópia em cache como reserva: online, o aplicativo sempre usa a versão publicada (o pedido à rede vai com
 * cache 'no-cache': o navegador confere com o servidor e não usa a cópia HTTP de até 10 min do GitHub Pages, para uma
 * correção chegar ao celular na abertura seguinte); offline, abre com a cópia.
 * Instalação (primeira visita e cada versão publicada): baixa o aplicativo inteiro (ARQUIVOS) para a cópia, com as bibliotecas
 * que só são usadas ao abrir um formato: uma visita basta para tudo funcionar offline (ADR-0010). Ou tudo, ou nada.
 * Rede muito lenta (D7, docs/relatorios/F0-medida-sw.md): se a página (app.html) não chega em LIMITE ms e há cópia dela,
 * a abertura inteira usa a cópia (trava de versão: nenhum arquivo dessa abertura vem da rede, para não misturar a versão
 * nova com a guardada); a rede continua em segundo plano e guarda a versão nova à parte, que entra na cópia no começo da
 * abertura seguinte. Se a página chega
 * a tempo, os demais arquivos esperam a rede. Na primeira visita não há cópia: nada muda. A trava fica num
 * cache próprio (TRAVA), para valer também se o navegador encerrar e reiniciar o service worker no meio da abertura; um
 * arquivo que não está na cópia (instalação ainda não terminada) vem da rede (ADR-0010). Só guarda arquivos do próprio site (GET); mapas, STAC e outros servidores passam direto.
 * Complementos (Configurações > Geral, persistencia/complementos-instalados.js), guardados como itens_addons/<nome>/: num pedido a itens/,
 * as listas .json do aplicativo e as dos complementos são somadas (somar-json.js); um .svg ou .css que o aplicativo não
 * tem vem do primeiro complemento (em ordem alfabética) que o tiver. Nada do aplicativo é substituído.
 * Recebe: os pedidos da página. Devolve: a resposta da rede (somada aos complementos) ou, sem rede, a do cache.
 */
const ESCOPO = self.registration.scope;
const CACHE = 'emi-' + new URL(ESCOPO).pathname;
const COMPLEMENTOS = 'emi-complementos' + (/\/dev\/emi[a-z]+\/$/.test(ESCOPO) ? '-dev' : '');   // o mesmo nome em persistencia/complementos-instalados.js e nucleo/util/edicao.js
const ITENS = new URL('itens/', ESCOPO).href;
const ADDONS = new URL('itens_addons/', ESCOPO).href;

self.addEventListener('install', (e) => e.waitUntil(instalar().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const LIMITE = 2500;              // ms de espera pela página antes de abrir com a cópia (D7)
const TRAVA = 'emi-trava-' + new URL(ESCOPO).pathname;   // aberturas (ids de cliente) que usam a cópia inteira
const travaUrl = (id) => new URL('__trava/' + encodeURIComponent(id), ESCOPO).href;

/** A abertura (cliente) está travada na cópia? */
async function travada(id) {
    return !!id && !!(await (await caches.open(TRAVA)).match(travaUrl(id)));
}

/** Trava a abertura na cópia (antes de a página chegar a ela: os pedidos dos arquivos já a encontram) */
async function travar(id) {
    await (await caches.open(TRAVA)).put(travaUrl(id), new Response(''));
}

/** Esquece as travas de aberturas que já fecharam */
async function limparTravas(id) {
    const c = await caches.open(TRAVA);
    const vivos = new Set((await self.clients.matchAll({ includeUncontrolled: true })).map(x => travaUrl(x.id)));
    vivos.add(travaUrl(id));
    await Promise.all((await c.keys()).filter(r => !vivos.has(r.url)).map(r => c.delete(r)));
}

const espera = (ms) => new Promise(r => setTimeout(r, ms));

const NOVO = CACHE + '-novo';     // versão nova (instalação ou segundo plano de uma abertura travada): entra na cópia na abertura seguinte
const BAIXADOS = CACHE + '-instalacao';   // arquivos de uma instalação em andamento; se ela falhar, a próxima tentativa continua daqui
const PARALELOS = 6;              // downloads ao mesmo tempo na instalação

/** Pede à rede (o navegador confere com o servidor: 'no-cache') */
const buscar = (req) => fetch(req, { cache: 'no-cache' });

/** Guarda a resposta boa no cache indicado */
async function guardar(nome, req, resp) {
    if (resp.ok) await (await caches.open(nome)).put(req, resp.clone());
    return resp;
}

/** No começo de uma abertura: o que chegou em segundo plano na abertura travada anterior passa para a cópia */
async function promover() {
    if (!(await caches.has(NOVO))) return;
    const novo = await caches.open(NOVO), cache = await caches.open(CACHE);
    // apaga só o que passou: uma instalação pode estar gravando em NOVO ao mesmo tempo
    for (const req of await novo.keys()) { await cache.put(req, await novo.match(req)); await novo.delete(req); }
}

/** A resposta guardada tem o conteúdo da lista (hash no formato da Subresource Integrity)? */
async function confere(resp, hash) {
    if (!resp) return false;
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await resp.arrayBuffer()));
    return 'sha256-' + btoa(String.fromCharCode(...bytes)) === hash;
}

/**
 * Baixa o aplicativo inteiro: só o que falta ou mudou, conferido pelo hash. Um download que falha ou não confere (publicação
 * ainda pela metade) recusa a instalação: o service worker anterior e a cópia continuam como estavam, e o navegador tenta de
 * novo em outra visita. No fim, o que a cópia não tinha entra nela, e o que mudou espera a próxima abertura (NOVO).
 */
async function instalar() {
    const cache = await caches.open(CACHE), baixados = await caches.open(BAIXADOS);
    const fila = Object.entries(ARQUIVOS), trocar = [];
    const baixar = async () => {
        for (let item = fila.shift(); item; item = fila.shift()) {
            const url = new URL(item[0], ESCOPO).href, hash = item[1];
            const atual = await caches.match(url, { cacheName: NOVO }) || await cache.match(url);
            if (await confere(atual, hash)) continue;
            if (!await confere(await baixados.match(url), hash)) await baixados.put(url, await fetch(url, { cache: 'no-cache', integrity: hash }));
            trocar.push(url);
        }
    };
    await Promise.all(Array.from({ length: PARALELOS }, baixar));
    const novo = await caches.open(NOVO);
    for (const url of trocar) await (await cache.match(url) ? novo : cache).put(url, await baixados.match(url));
    await caches.delete(BAIXADOS);
}

/**
 * Rede primeiro; sem rede, a cópia guardada; rede lenta na página, a cópia na abertura inteira (D7). Numa abertura
 * travada, a rede em segundo plano guarda a versão nova à parte (NOVO): a cópia não muda no meio da abertura.
 * Recebe: o evento fetch e o pedido (o do evento, por padrão). Devolve: a resposta.
 */
async function doSite(e, req = e.request) {
    const cache = await caches.open(CACHE);
    const navegacao = req.mode === 'navigate';
    if (!navegacao && await travada(e.clientId)) {
        const guardada = await cache.match(req);
        if (guardada) { e.waitUntil(buscar(req).then(r => guardar(NOVO, req, r)).catch(() => {})); return guardada; }
    }
    if (navegacao) await promover();
    const rede = buscar(req);
    if (navegacao) {
        const guardada = await cache.match(req, { ignoreSearch: true });
        if (guardada) {
            const r = await Promise.race([rede.then(resp => ({ resp }), () => ({ erro: true })), espera(LIMITE).then(() => null)]);
            if (r && r.resp) return guardar(CACHE, req, r.resp);
            if (!r) {
                await travar(e.resultingClientId);
                e.waitUntil(Promise.all([limparTravas(e.resultingClientId), rede.then(resp => guardar(NOVO, req, resp)).catch(() => {})]));
            }
            return guardada;
        }
    }
    try {
        return await guardar(CACHE, req, await rede);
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

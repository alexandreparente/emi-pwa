import { SUFIXO_DEV } from '#nucleo/util/edicao.js';
/**
 * Cache dos ladrilhos do mapa base para uso sem internet (Configurações > Mapa base > Uso sem internet). Rede primeiro: com
 * internet, o ladrilho vem do servidor (o navegador segue os cabeçalhos de cache dele) e uma cópia fica guardada; sem
 * internet, ou com o servidor fora, vale a cópia. Só os ladrilhos que o usuário viu: nada é baixado antes (as políticas
 * dos servidores, como a do OpenStreetMap, proíbem baixar áreas para depois).
 * Guarda no Cache Storage (cache próprio, fora do service worker, que só trata o próprio site). Passado o limite, apaga os
 * guardados primeiro (ordem de entrada, a do Cache Storage) até ficar em 90% dele. Desligado, apaga tudo.
 * Ao ligar, pede ao navegador armazenamento persistente (navigator.storage.persist), para ele não apagar sozinho.
 *
 *   configurarCache({ ligado, mb })   liga, desliga (apaga) ou muda o limite
 *   ladrilho(url) → Promise<Blob>     o ladrilho, da rede ou da cópia (lança se não houver nenhum dos dois)
 *   usoCache() → Promise<number>      bytes guardados
 *   limparCache() → Promise<void>     apaga os guardados
 */
const NOME = 'emimap-ladrilhos' + SUFIXO_DEV;
const TAMANHO = 'x-emimap-tamanho';   // cabeçalho da cópia com o tamanho em bytes

let ligado = false, limite = 0, total = null;
let fila = Promise.resolve();   // as escritas, uma por vez (o total não se perde em escritas simultâneas)
const emFila = (f) => (fila = fila.then(f, f));

const temCache = () => typeof caches !== 'undefined';
const abrir = () => caches.open(NOME);
const tamanhoDe = (resp) => Number(resp.headers.get(TAMANHO)) || 0;

async function somar(c) {
    let s = 0;
    for (const req of await c.keys()) { const r = await c.match(req); if (r) s += tamanhoDe(r); }
    return s;
}

async function podar(c) {
    if (total <= limite) return;
    const alvo = limite * 0.9;
    for (const req of await c.keys()) {
        if (total <= alvo) break;
        const r = await c.match(req);
        await c.delete(req);
        total -= r ? tamanhoDe(r) : 0;
    }
}

export function configurarCache({ ligado: l, mb }) {
    const antes = ligado;
    ligado = !!l && temCache();
    limite = Math.max(1, Number(mb) || 0) * 1024 * 1024;
    if (!ligado && antes) limparCache();
    if (ligado && !antes) navigator.storage?.persist?.().catch(() => {});
    if (ligado) emFila(async () => { const c = await abrir(); if (total === null) total = await somar(c); await podar(c); });
}

function guardar(url, blob) {
    return emFila(async () => {
        if (!ligado) return;
        const c = await abrir();
        if (total === null) total = await somar(c);
        const velha = await c.match(url);
        if (velha) { total -= tamanhoDe(velha); await c.delete(url); }   // de novo no fim da fila: o visto há pouco fica
        await c.put(url, new Response(blob, { headers: { 'content-type': blob.type || 'image/png', [TAMANHO]: String(blob.size) } }));
        total += blob.size;
        await podar(c);
    }).catch(() => {});   // cota cheia ou cache indisponível: segue sem guardar
}

export async function ladrilho(url) {
    try {
        const resp = await fetch(url, { mode: 'cors', credentials: 'omit' });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const blob = await resp.blob();
        if (ligado) guardar(url, blob);
        return blob;
    } catch (erro) {
        if (temCache()) {
            const copia = await (await abrir()).match(url);
            if (copia) return copia.blob();
        }
        throw erro;
    }
}

export async function usoCache() {
    if (!temCache()) return 0;
    return emFila(async () => (total === null ? (total = await somar(await abrir())) : total));
}

export function limparCache() {
    if (!temCache()) return Promise.resolve();
    return emFila(async () => { await caches.delete(NOME); total = 0; });
}

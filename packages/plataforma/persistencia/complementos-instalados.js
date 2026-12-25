import { SUFIXO_DEV } from '#nucleo/util/edicao.js';
/**
 * Complementos instalados (Configurações > Geral): os arquivos de cada complemento (nucleo/util/complementos-pacote.js) ficam no Cache
 * Storage do navegador, no endereço que teriam em itens_addons/<nome>/ deste aplicativo. O service worker (sw.js) soma o que
 * eles trazem aos itens/ do aplicativo; os catálogos não sabem de onde vêm. Instalar um complemento que já existe substitui
 * a pasta dele; remover apaga a pasta. Cada aplicativo tem os seus.
 * Recebe: [{ nome, arquivos: [{ caminho, tipo, bytes }] }]. Devolve: os complementos instalados, [{ nome, arquivos, pastas }].
 */
export const CACHE_COMPLEMENTOS = 'emi-complementos' + SUFIXO_DEV;   // o mesmo nome em sw.js

// este módulo está em js/persistencia/: a pasta do aplicativo fica dois níveis acima
const BASE = new URL('../../../itens_addons/', import.meta.url).href;

const abrir = () => {
    if (!globalThis.caches) throw new Error('este navegador não guarda complementos (é preciso HTTPS ou localhost)');
    return caches.open(CACHE_COMPLEMENTOS);
};

/** Endereços guardados deste aplicativo, como [complemento, caminho] */
async function chaves(c) {
    return (await c.keys()).map(r => r.url).filter(u => u.startsWith(BASE)).map(u => { const [nome, ...resto] = u.slice(BASE.length).split('/'); return [nome, resto.join('/'), u]; });
}

export async function listarComplementos() {
    if (!globalThis.caches) return [];
    const porNome = new Map();
    for (const [nome, caminho] of await chaves(await abrir())) {
        if (!porNome.has(nome)) porNome.set(nome, []);
        porNome.get(nome).push(caminho);
    }
    return [...porNome].sort(([a], [b]) => a.localeCompare(b)).map(([nome, caminhos]) => ({ nome, arquivos: caminhos.length, pastas: [...new Set(caminhos.map(c => c.split('/')[0]))].sort() }));
}

/** Apaga a pasta do complemento */
export async function removerComplemento(nome) {
    const c = await abrir();
    await Promise.all((await chaves(c)).filter(([n]) => n === nome).map(([, , u]) => c.delete(u)));
}

export async function instalarComplementos(complementos) {
    const c = await abrir();
    for (const { nome, arquivos } of complementos) {
        await removerComplemento(nome);
        for (const a of arquivos) {
            await c.put(new URL(nome + '/' + a.caminho, BASE).href, new Response(a.bytes, { headers: { 'Content-Type': a.tipo + (a.tipo === 'image/svg+xml' ? '' : '; charset=utf-8') } }));
        }
    }
    return listarComplementos();
}

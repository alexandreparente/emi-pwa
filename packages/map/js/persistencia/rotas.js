import { armazenamento } from '#plataforma/persistencia/armazenamento.js';

/**
 * Redes de ruas (arquivos .efrb do roadgraph-router), guardadas no navegador (IndexedDB): a lista
 * (id, nome do arquivo, tamanho, data) numa chave e cada arquivo noutra, para a lista se ler sem carregar os arquivos.
 * Guardado uma vez, o arquivo abre de novo sem internet e sem o original.
 *   await listarRedes() → [{ id, nome, tamanho, guardada }]
 *   await guardarRede(arquivo) → a entrada da lista (um arquivo com o mesmo nome substitui o anterior)
 *   await lerRede(id) → Blob ou null;  await apagarRede(id)
 * Sem armazenamento (testes no Node), a lista fica vazia e nada é guardado.
 */
const LISTA = 'emimap.redes';
const chave = (id) => 'emimap.rede.' + id;

export async function listarRedes() {
    const s = armazenamento();
    if (!s) return [];
    const got = await s.get(LISTA);
    return Array.isArray(got[LISTA]) ? got[LISTA] : [];
}

export async function guardarRede(arquivo) {
    const s = armazenamento();
    const lista = await listarRedes();
    const antiga = lista.find(r => r.nome === arquivo.name);
    const id = antiga ? antiga.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const entrada = { id, nome: arquivo.name, tamanho: arquivo.size, guardada: new Date().toISOString() };
    if (s) {
        await s.set({ [chave(id)]: arquivo });
        await s.set({ [LISTA]: [...lista.filter(r => r.id !== id), entrada] });
    }
    return entrada;
}

export async function lerRede(id) {
    const s = armazenamento();
    if (!s) return null;
    const got = await s.get(chave(id));
    return got[chave(id)] || null;
}

export async function apagarRede(id) {
    const s = armazenamento();
    if (!s) return;
    await s.remove(chave(id));
    await s.set({ [LISTA]: (await listarRedes()).filter(r => r.id !== id) });
}


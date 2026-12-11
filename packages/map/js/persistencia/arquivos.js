import { armazenamento } from '#plataforma/persistencia/armazenamento.js';

/**
 * Arquivos das camadas de imagem (GeoTIFF/COG e GeoPDF) guardados no navegador (IndexedDB), um por camada, fora da lista de
 * camadas (que é regravada a cada mudança): assim a imagem abre de novo sem internet e sem o arquivo original.
 *   await guardarArquivo(id, blob);  await lerArquivo(id) → Blob ou null;  await apagarArquivo(id)
 * Sem armazenamento (testes no Node), nada é guardado e lerArquivo devolve null.
 */
const chave = (id) => 'emimap.arquivo.' + id;

export async function guardarArquivo(id, blob) {
    const s = armazenamento();
    if (s) await s.set({ [chave(id)]: blob });
}

export async function lerArquivo(id) {
    const s = armazenamento();
    if (!s) return null;
    const got = await s.get(chave(id));
    return got[chave(id)] || null;
}

export async function apagarArquivo(id) {
    const s = armazenamento();
    if (s) await s.remove(chave(id));
}

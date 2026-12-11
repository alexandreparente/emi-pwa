import { parseProviderList } from '../nucleo/util/mapa-xyz.js';

/**
 * Lê o provedores.json de `url`, valida (`parseProviderList`, em nucleo/util/mapa-xyz.js) e entrega os avisos a `notify(texto)`.
 * Se a lista não carregar, devolve uma lista vazia.
 * @returns {Promise<{ providers: object[], defaultId: string, ignored: string[] }>}
 */
export async function lerProvedores(url, notify = () => {}) {
    let cfg = null;
    try {
        const resp = await fetch(url);
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        cfg = await resp.json();
    } catch (err) {
        notify('Não foi possível carregar a lista de mapas base (' + err.message + ').');
    }
    const lista = parseProviderList(cfg);
    lista.ignored.forEach(notify);
    return lista;
}

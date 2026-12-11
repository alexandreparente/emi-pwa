import { userCatalog } from '../persistencia/itens-usuario.js';
import { arranjar } from '../persistencia/padroes.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { customProvider, parseTileTemplate, providerCredit } from '#nucleo/util/mapa-xyz.js';
import { lerProvedores } from '#plataforma/catalogos/ler-provedores.js';
import { mesclarOficiais, proprios } from '#nucleo/util/substituicoes.js';

/**
 * Fonte do mapa base: o provedor escolhido em "Mapa base" (lista de itens/provedores/provedores.json)
 * e os mapas base salvos pelo usuário em Configurações, marcados com *. A interface é a única fonte do valor.
 */

const $ = (id) => document.getElementById(id);

const PROVIDERS_URL = new URL('../../itens/provedores/provedores.json', import.meta.url);

/** Provedores de itens/provedores/provedores.json, na ordem da lista */
let official = [];

/** Provedores em uso (os oficiais e os do usuário), por id */
const registry = new Map();
let defaultId = '';

/** Mapas base que vêm com o aplicativo (lidos do provedores.json) */
export const officialProviders = () => official.slice();

/**
 * Lê o provedores.json, guarda os provedores e monta as opções do seletor "Mapa base": os provedores da
 * lista e os do usuário. Se a lista não carregar, ficam só os do usuário.
 * `notify(texto)` recebe os avisos (por exemplo, um aviso na tela).
 */
export async function loadProviders(notify = () => {}) {
    const lista = await lerProvedores(PROVIDERS_URL, notify);
    official = lista.providers;
    defaultId = lista.defaultId;
    syncUserProviders();
}

/** Reúne os provedores oficiais e os do usuário e refaz as opções de "Mapa base" */
export function syncUserProviders() {
    registry.clear();
    official.forEach(p => registry.set(p.id, p));
    /** Provedor de um mapa base do usuário, com o id e o nome dados (null se o endereço não vale) */
    const doUsuario = (u, id, name) => {
        const parsed = parseTileTemplate(u.url);
        if (!parsed.ok) return null;
        const built = customProvider(parsed, u.credit);
        return { id, name, url: built.url, attr: built.attr, host: parsed.host, pattern: parsed.pattern };
    };
    const itens = userCatalog().providers;
    // a versão do usuário de um mapa base do aplicativo fica no lugar dele, com o mesmo id (nucleo/util/substituicoes.js)
    mesclarOficiais(official, itens).forEach(({ oficial, copia }) => { const p = copia && doUsuario(copia, oficial.id, copia.name); if (p) registry.set(oficial.id, p); });
    proprios(itens).forEach(u => { const p = doUsuario(u, u.id, u.name + ' *'); if (p) registry.set(u.id, p); });
    const select = $('map-base');
    if (!select) return;
    const previous = select.value;
    const option = (value, text) => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = text;
        return opt;
    };
    // no seletor, a ordem de Configurações e sem os ocultos; o registro guarda todos (definições salvas com um oculto ainda abrem)
    select.replaceChildren(...arranjar('providers', [...registry.values()], p => p.id).map(p => option(p.id, p.name)));
    const keeps = registry.has(previous);
    select.value = keeps ? previous : defaultId;
    refreshSelect(select);
    if (previous && !keeps) select.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Provedor da lista escolhido em "Mapa base" (o padrão da lista, se o valor não existir mais) */
function baseKey() {
    const key = $('map-base').value;
    return registry.has(key) ? key : defaultId;
}

/** Provedor pelo código */
export function providerOf(key) {
    return registry.get(key) || null;
}

/** Provedores tentados, em ordem: o escolhido e o padrão da lista */
export function sourceOrder() {
    const order = [];
    [baseKey(), defaultId].forEach(k => { if (k && !order.includes(k)) order.push(k); });
    return order;
}

/** Identifica a fonte nas assinaturas de cache (muda quando o provedor muda) */
export function sourceSig() {
    return baseKey();
}

/** Crédito do mapa base para a legenda do relatório */
export function sourceCredit() {
    const base = registry.get(baseKey());
    return base ? providerCredit(base) : 'Mapa base: indisponível';
}

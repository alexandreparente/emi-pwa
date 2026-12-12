import { setComboboxOptions } from '#interface/componentes/govbr-ds-mod/combobox/combobox.js';
import { arranjar, cleanTimbre, cleanTimbreName, timbreNameFromText, userCatalog } from '#nucleo/util/portas.js';
import { entradasEfetivas } from '#nucleo/util/substituicoes.js';

/**
 * Timbre: sugestões do campo "Texto do timbre" (combobox editável). Cada timbre tem nome (1 linha, mostrado na lista
 * e na combobox) e texto (até 4 linhas, o que vai para o campo e para o documento). Comum aos dois aplicativos; usa os
 * itens do usuário de persistencia/itens-usuario.js (`userCatalog` e os `clean*`), que cada app tem.
 *  - Os que vêm com o aplicativo: itens/timbres/timbres.json.
 *  - Os que o usuário salvou em Configurações > Timbres, depois.
 */
const TIMBRES_URL = new URL('../../../itens/timbres/timbres.json', import.meta.url);

/** Timbres que já vêm com o aplicativo: { name, text } */
let defaultTimbres = [];

/** Valida o timbres.json: itens { name, text } (ou só o texto, e o nome é a 1ª linha); vazios e nomes repetidos são descartados */
export function parseTimbreList(cfg) {
    const list = Array.isArray(cfg && cfg.timbres) ? cfg.timbres : [];
    const seen = new Set();
    return list.map(t => {
        const isObj = !!t && typeof t === 'object';
        if (!isObj && typeof t !== 'string') return null;
        const text = cleanTimbre(isObj ? t.text : t);
        const name = (isObj && cleanTimbreName(t.name)) || timbreNameFromText(text);
        return text && name ? { name, text } : null;
    }).filter(t => t && !seen.has(t.name.toLowerCase()) && seen.add(t.name.toLowerCase()));
}

/** Lê o timbres.json. `notify(texto)` recebe os avisos */
export async function loadTimbreDefaults(notify = () => {}) {
    try {
        const resp = await fetch(TIMBRES_URL);
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        defaultTimbres = parseTimbreList(await resp.json());
    } catch (err) { notify('Não foi possível carregar a lista de timbres (' + err.message + ').'); }
}

/** Timbres oferecidos: os do aplicativo (ou a versão do usuário que os substitui) e os do usuário, na ordem de Configurações, sem os ocultos e sem repetir o nome, como { label: nome, value: texto } */
export function timbreOptions() {
    const seen = new Set();
    return arranjar('timbres', entradasEfetivas(defaultTimbres, userCatalog().timbres, { id: t => t.name, converter: (u, o) => o ? { ...o, name: u.name, text: u.text } : u }), e => e.chave).map(e => e.item)
        .filter(t => !seen.has(t.name.toLowerCase()) && seen.add(t.name.toLowerCase()))
        .map(t => ({ label: t.name, value: t.text }));
}

/** Timbres que vêm com o aplicativo, como { name, text } (para listar em Configurações e evitar repetição) */
export const defaultTimbreList = () => defaultTimbres.slice();

/** Refaz as sugestões do campo */
export function syncTimbreList() {
    const input = document.getElementById('timbre-text');
    if (input) setComboboxOptions(input, timbreOptions());
}

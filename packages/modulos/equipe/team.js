import { setComboboxOptions } from '#interface/componentes/govbr-ds-mod/combobox/combobox.js';
import { arranjar, cleanRole, userCatalog } from '#nucleo/util/portas.js';
import { entradasEfetivas } from '#nucleo/util/substituicoes.js';

/**
 * Equipe: sugestões dos campos "Nome do Responsável" e "Cargo" (comboboxes editáveis; o campo começa vazio e aceita
 * qualquer texto digitado). Comum aos dois aplicativos; usa os itens do usuário de persistencia/itens-usuario.js
 * (`userCatalog`, `cleanRole`), que cada app tem.
 *  - Nomes: os salvos em Configurações > Equipe.
 *  - Cargos: os de itens/equipe/cargos.json e, depois, os salvos em Configurações > Cargos.
 */
const ROLES_URL = new URL('../../../itens/equipe/cargos.json', import.meta.url);

/** Cargos que já vêm com o aplicativo */
let defaultRoles = [];

/** Valida o cargos.json: textos não vazios (podem ter mais de uma linha), sem repetição */
export function parseRoleList(cfg) {
    const list = Array.isArray(cfg && cfg.cargos) ? cfg.cargos : [];
    const seen = new Set();
    return list.map(cleanRole).filter(c => c && !seen.has(c.toLowerCase()) && seen.add(c.toLowerCase()));
}

/** Lê o cargos.json. `notify(texto)` recebe os avisos */
export async function loadRoleDefaults(notify = () => {}) {
    try {
        const resp = await fetch(ROLES_URL);
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        defaultRoles = parseRoleList(await resp.json());
    } catch (err) { notify('Não foi possível carregar a lista de cargos (' + err.message + ').'); }
}

/** Cargos oferecidos: os do aplicativo (ou a versão do usuário que os substitui) e os do usuário, na ordem de Configurações, sem os ocultos e sem repetir */
export function roleOptions() {
    const seen = new Set();
    return arranjar('roles', entradasEfetivas(defaultRoles, userCatalog().roles, { id: r => r, converter: u => u.name }), e => e.chave).map(e => e.item).filter(r => !seen.has(r.toLowerCase()) && seen.add(r.toLowerCase()));
}

/** Cargos que vêm com o aplicativo (para listar em Configurações e evitar repetição) */
export const defaultRoleList = () => defaultRoles.slice();

function fill(id, values) { const input = document.getElementById(id); if (input) setComboboxOptions(input, values); }

/** Refaz as sugestões dos dois campos */
export function syncTeamLists() {
    fill('resp-name', userCatalog().people.map(p => p.name));
    fill('resp-role', roleOptions());
}

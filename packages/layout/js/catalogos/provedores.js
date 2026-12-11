import { userCatalog } from '../persistencia/itens-usuario.js';
import { lerProvedores } from '#plataforma/catalogos/ler-provedores.js';
import { listaEfetiva } from '#nucleo/util/substituicoes.js';

/**
 * Mapas base XYZ, lidos de itens/provedores/provedores.json (lista única, do compartilhado; formato e como
 * acrescentar um: nucleo/util/mapa-xyz.js; leitura: catalogos/ler-provedores.js). Cada um é { id, name, url (modelo do endereço), credit }. Os do usuário
 * (Configurações > XYZ) vêm depois.
 */
export const XYZ_OFICIAIS = [];
export let XYZ_PADRAO = '';
const URL_LISTA = new URL('../../itens/provedores/provedores.json', import.meta.url);

export async function carregarXyzOficiais(notify = () => {}) {
    const lista = await lerProvedores(URL_LISTA, notify);
    XYZ_OFICIAIS.splice(0, XYZ_OFICIAIS.length, ...lista.providers.map(p => ({ id: p.id, name: p.name, url: p.template, credit: p.creditText })));
    XYZ_PADRAO = lista.defaultId;
}

/** Mapas base oferecidos: os do aplicativo (ou a versão do usuário que os substitui, com o mesmo id) e, depois, os do usuário */
export const todosProvedores = () => listaEfetiva(XYZ_OFICIAIS, userCatalog().providers, { converter: (u, o) => o ? { ...o, name: u.name, url: u.url, credit: u.credit } : u });

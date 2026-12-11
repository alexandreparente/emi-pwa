import { lerProvedores } from '#plataforma/catalogos/ler-provedores.js';

/**
 * Mapas base do EMIMap: a lista de itens/provedores/provedores.json (a mesma dos outros aplicativos, somada aos complementos
 * pelo service worker), validada em nucleo/util/mapa-xyz.js. Só leitura: os mapas base cadastrados pelo usuário ficam nas
 * preferências (Configurações > Mapa base, nucleo/mapas-base.js).
 * Recebe: notify(texto) para os avisos. Devolve: { providers: [{ id, name, template, creditText, … }], defaultId }.
 */
export const carregarProvedores = (notify) => lerProvedores(new URL('../../itens/provedores/provedores.json', import.meta.url), notify);

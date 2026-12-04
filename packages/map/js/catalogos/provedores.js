import { lerProvedores } from './ler-provedores.js';

/**
 * Mapas base do EMIMap: a lista de itens/provedores/provedores.json (a mesma dos outros aplicativos, somada aos complementos
 * pelo service worker), validada em nucleo/util/mapa-xyz.js. Só leitura: os mapas base do usuário ficam para outra versão.
 * Recebe: notify(texto) para os avisos. Devolve: { providers: [{ id, name, template, creditText, … }], defaultId }.
 */
export const carregarProvedores = (notify) => lerProvedores(new URL('../../itens/provedores/provedores.json', import.meta.url), notify);

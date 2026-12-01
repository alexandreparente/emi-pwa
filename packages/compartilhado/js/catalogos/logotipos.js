import { criarListaSvg } from './criar-lista-svg.js';

/** Galeria de logotipos: lida de itens/logotipos/logotipos.json (como acrescentar itens: catalogos/criar-lista-svg.js) */
export const listaLogos = criarListaSvg({ pasta: 'logotipos', chave: 'logotipos', nomes: { item: 'Logotipo', ignorado: 'ignorado', lista: 'logotipos' } });
export const LOGOS = listaLogos.itens;
export const parseLogoList = listaLogos.parse;
export const loadLogoCatalog = listaLogos.carregar;
export const findLogo = listaLogos.achar;
export const logoUrl = listaLogos.url;

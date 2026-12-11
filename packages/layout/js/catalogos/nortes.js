import { criarListaSvg } from '#plataforma/catalogos/criar-lista-svg.js';

/** Galeria de setas de norte: lida de itens/nortes/nortes.json (como acrescentar itens: catalogos/criar-lista-svg.js) */
export const listaNortes = criarListaSvg({ pasta: 'nortes', chave: 'nortes', nomes: { item: 'Seta de norte', ignorado: 'ignorada', lista: 'setas de norte' } });
export const NORTES = listaNortes.itens;
export const parseNorteList = listaNortes.parse;
export const loadNorteCatalog = listaNortes.carregar;
export const findNorte = listaNortes.achar;
export const norteUrl = listaNortes.url;

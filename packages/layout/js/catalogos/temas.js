import { userCatalog } from '../persistencia/itens-usuario.js';
import { arranjar } from '../persistencia/padroes.js';
import { criarTemasOficiais } from '#plataforma/catalogos/criar-temas-oficiais.js';
import { MODELO } from '../nucleo/tema/campos-tema.js';

/** Temas do layout: lidos de itens/temas/temas.json (mecanismo em criar-temas-oficiais.js) */
const temasOficiais = criarTemasOficiais({ select: 'tema', obrigatorias: MODELO.obrigatorias, doUsuario: () => userCatalog().themes,
    arranjar: (itens, chave) => arranjar('themes', itens, chave) });

export const officialThemes = temasOficiais.oficiais;
export const cssTemaOficial = temasOficiais.css;
export const temaPadraoOficial = temasOficiais.padrao;
export const loadThemes = temasOficiais.carregar;
export const syncUserThemes = temasOficiais.sincronizarUsuario;

import { parseTileTemplate } from '#nucleo/util/mapa-xyz.js';
import { bus } from '../nucleo/aplicativo-estado.js';
import { MODELO } from '../nucleo/tema/campos-tema.js';
import { novoIdUsuario, limparLinhas } from '#nucleo/util/limpar.js';
import { criarSaneadores } from '#plataforma/persistencia/saneadores.js';
import { criarItensUsuario } from '#plataforma/persistencia/criar-itens-usuario.js';

/**
 * Itens do usuário do EMIPhoto: temas, logotipos, mapas base, timbres e equipe (responsáveis e cargos) criados na
 * janela de Configurações. O mecanismo (armazenamento do navegador, validação, limites, importação) é o
 * mesmo do EMILayout e fica em persistencia/criar-itens-usuario.js e saneadores.js; aqui entram só a chave, os
 * limites e os tipos deste aplicativo.
 *
 * Os itens oficiais (pasta itens/) não passam por aqui.
 *
 * Formato (chave `emiphoto.userCatalog`):
 *   { version: 1,
 *     themes:    [{ id, name, css }],               id = identificador do tema, lido do CSS
 *     logos:     [{ id, name, svg }],
 *     providers: [{ id, name, url, credit }],
 *     people:    [{ id, name }],                    responsáveis
 *     roles:     [{ id, name }],                    cargos
 *     timbres:   [{ id, name, text }] }             name = nome do timbre (1 linha); text = texto do timbre (até 4 linhas)
 *   Os ids de logotipos, mapas base, responsáveis e cargos começam com "u-".
 */

/** Limites: itens por lista, tamanho do nome e do SVG, para o armazenamento não crescer sem controle */
export const LIMITS = {
    items: { themes: 50, logos: 50, providers: 50, people: 200, roles: 100, timbres: 50 },
    nameLength: 60, creditLength: 120, roleLength: 120, roleLines: 3, timbreLength: 400, timbreLines: 4, timbreNameLength: 30, svgBytes: 512 * 1024
};

const saneadores = criarSaneadores({ limites: LIMITS, parseTileTemplate, obrigatorias: MODELO.obrigatorias });
export const cleanRole = saneadores.cleanRole;
export const cleanTimbre = saneadores.cleanTimbre;
export const cleanTimbreName = saneadores.cleanTimbreName;
export const timbreNameFromText = saneadores.timbreNameFromText;
export const sanitizeTheme = saneadores.sanitizeTheme;
export const sanitizeSvg = saneadores.sanitizeSvg;
export const sanitizeProvider = saneadores.sanitizeProvider;
export const sanitizeName = saneadores.sanitizeName;
export const sanitizeRole = saneadores.sanitizeRole;
export const sanitizeTimbre = saneadores.sanitizeTimbre;
export const cleanLines = limparLinhas;
export const newId = novoIdUsuario;

const itens = criarItensUsuario({
    chave: 'emiphoto.userCatalog', app: 'EMIPhoto', limites: LIMITS,
    tipos: { themes: sanitizeTheme, logos: sanitizeSvg, providers: sanitizeProvider, people: sanitizeName, roles: sanitizeRole, timbres: sanitizeTimbre },
    nomeUnico: ['people', 'roles', 'timbres'],
    aoMudar: () => bus.emit('user-catalog-change'),
});

export const KINDS = itens.KINDS;
export const sanitizeCatalog = itens.sanitizeCatalog;
export const isPersistent = itens.isPersistent;
export const userCatalog = itens.userCatalog;
export const loadUserCatalog = itens.loadUserCatalog;
export const addItem = itens.addItem;
export const updateItem = itens.updateItem;
export const removeItem = itens.removeItem;
export const mergeItems = itens.mergeItems;
export const exportCatalog = itens.exportCatalog;
export const importCatalog = itens.importCatalog;

export const findUserLogo = (id) => userCatalog().logos.find(l => l.id === id) || null;

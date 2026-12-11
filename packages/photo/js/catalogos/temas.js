import { userCatalog } from '../persistencia/itens-usuario.js';
import { arranjar, padroesDe } from '../persistencia/padroes.js';
import { criarTemasOficiais } from '#plataforma/catalogos/criar-temas-oficiais.js';
import { MODELO } from '../nucleo/tema/campos-tema.js';

/**
 * Temas do relatório: lidos de itens/temas/temas.json (mecanismo em criar-temas-oficiais.js).
 * Já vem selecionado o tema marcado com a estrela em Configurações ou, sem escolha, o padrão do aplicativo.
 */
const temasOficiais = criarTemasOficiais({
    select: 'report-theme',
    obrigatorias: MODELO.obrigatorias,
    doUsuario: () => userCatalog().themes,
    inicial: (padrao) => padroesDe('themes', [padrao])[0] || padrao,
    arranjar: (itens, chave) => arranjar('themes', itens, chave),
});

export const officialThemes = temasOficiais.oficiais;
export const cssTemaOficial = temasOficiais.css;
export const temaPadraoOficial = temasOficiais.padrao;
export const loadThemes = temasOficiais.carregar;

/** Se o tema selecionado foi excluído, volta ao inicial e o relatório é redesenhado */
export function syncUserThemes() {
    if (temasOficiais.sincronizarUsuario()) document.getElementById('report-theme').dispatchEvent(new Event('change', { bubbles: true }));
}

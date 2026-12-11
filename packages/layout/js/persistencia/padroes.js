import { criarPadroes } from '#plataforma/persistencia/criar-padroes.js';
import { criarArranjos } from '#plataforma/persistencia/criar-arranjos.js';

/**
 * Preferências das listas de Configurações do EMILayout: itens padrão (estrela; criar-padroes.js) e a ordem e os itens ocultos de
 * cada lista (subir, descer e olho; criar-arranjos.js). É a porta `padroes` do compartilhado.
 */
const padroes = criarPadroes('emilayout.padroes');
const arranjos = criarArranjos('emilayout.arranjos');
export const carregarPadroes = async (notify) => { await padroes.carregarPadroes(notify); await arranjos.carregarArranjos(notify); };
export const padroesDe = padroes.padroesDe;
export const ehPadrao = padroes.ehPadrao;
export const alternarPadrao = padroes.alternarPadrao;
export const arranjar = arranjos.arranjar;
export const ehOculto = arranjos.ehOculto;
export const alternarOculto = arranjos.alternarOculto;
export const moverItem = arranjos.moverItem;

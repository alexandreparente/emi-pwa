import { criarPadroes } from './criar-padroes.js';

/** Itens padrão (estrela em Configurações) do EMILayout; ver criar-padroes.js */
const padroes = criarPadroes('emilayout.padroes');
export const carregarPadroes = padroes.carregarPadroes;
export const padroesDe = padroes.padroesDe;
export const ehPadrao = padroes.ehPadrao;
export const alternarPadrao = padroes.alternarPadrao;

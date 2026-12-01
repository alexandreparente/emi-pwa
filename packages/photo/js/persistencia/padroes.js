import { criarPadroes } from './criar-padroes.js';

/** Tema padrão (estrela em Configurações) do EMIPhoto; ver criar-padroes.js. Tipos usados: themes */
const padroes = criarPadroes('emiphoto.padroes');
export const carregarPadroes = padroes.carregarPadroes;
export const padroesDe = padroes.padroesDe;
export const ehPadrao = padroes.ehPadrao;
export const alternarPadrao = padroes.alternarPadrao;

import { estiloDe, larguraValida, tamanhoValido } from './estilo.js';
import { COR_RE, TRANSP_PADRAO, transpValida, padraoValido } from '#nucleo/vector/estilo-camada.js';

/**
 * Camadas FIXAS (Centróide, Vértices e Limites municipais; ver camadas-ordem.js) com o MESMO modelo de estilo das camadas de
 * arquivo (estilo.js): nome, modelo, padrão, cor do traço, largura, cor e transparência do preenchimento e, nos pontos,
 * o tamanho. Limites municipais é de polígono e Centróide e Vértices são de ponto; a janela Propriedades da camada é a mesma
 * (camadas-cartao.js), com área, vértices e a contagem de pontos inativos. Puro, sem DOM.
 *
 * st.estiloFixas = { '@vertices': { nome, modeloId, padrao, ponto, cor, preenchimento, transparencia, transpTraco, transpPonto, largura, tamanho, legenda }, … }:
 * só as camadas que o usuário mudou; as demais valem o PADRAO_FIXAS (os mesmos valores dos modelos de itens/legendas).
 */
export const PADRAO_FIXAS = {
    '@centroide': { tipo: 'ponto', nome: 'Centróide', modeloId: 'o-centroide', ponto: 'circulo-ponto', cor: '#111111', preenchimento: '#ffffff', largura: .3, tamanho: 1.5 },
    '@vertices': { tipo: 'ponto', nome: 'Vértices', modeloId: 'o-vertices', ponto: 'circulo', cor: '#ffffff', preenchimento: '#111111', largura: .15, tamanho: .55 },
    '@municipios': { tipo: 'poligono', nome: 'Limites municipais', modeloId: 'o-limites-municipais', padrao: 'poligono-tracejado', cor: '#555555', preenchimento: '', transparencia: 100, largura: .2, tamanho: '' }
};
export const MAX_NOME_FIXA = 60;
export const tipoFixa = (id) => (PADRAO_FIXAS[id] || {}).tipo || 'poligono';

/** Camada fixa completa e válida a partir do que veio (st.estiloFixas[id] ou arquivo de definições); o que falta vale o padrão */
export function normalizarFixa(id, raw) {
    const pad = PADRAO_FIXAS[id]; if (!pad) return null;
    const e = raw && typeof raw === 'object' ? raw : {};
    const nome = typeof e.nome === 'string' ? e.nome.replace(/\s+/g, ' ').trim().slice(0, MAX_NOME_FIXA) : '';
    const cor = (v, p) => (typeof v === 'string' && COR_RE.test(v) ? v.toLowerCase() : p);
    return {
        id, fixa: true, tipo: pad.tipo, nome: nome || pad.nome, modeloId: typeof e.modeloId === 'string' ? e.modeloId : (nome ? '' : pad.modeloId),
        padrao: padraoValido('poligono', e.padrao) && pad.tipo === 'poligono' ? e.padrao : (pad.padrao || 'poligono'),
        ponto: padraoValido('ponto', e.ponto) && pad.tipo === 'ponto' ? e.ponto : (pad.ponto || 'circulo'),
        cor: cor(e.cor, pad.cor), preenchimento: 'preenchimento' in e ? cor(e.preenchimento, '') : pad.preenchimento,
        transparencia: 'transparencia' in e ? transpValida(e.transparencia) : (pad.transparencia ?? TRANSP_PADRAO),
        transpTraco: transpValida(e.transpTraco, 0), transpPonto: transpValida(e.transpPonto, 0),
        largura: larguraValida(e.largura) ?? pad.largura, tamanho: pad.tipo === 'ponto' ? (tamanhoValido(e.tamanho) ?? pad.tamanho) : '',
        legenda: e.legenda !== false
    };
}

const CAMPOS = ['nome', 'modeloId', 'padrao', 'ponto', 'cor', 'preenchimento', 'transparencia', 'transpTraco', 'transpPonto', 'largura', 'tamanho', 'legenda'];
/** Só as camadas que diferem do padrão, já normalizadas (é o que vai para as definições) */
export function limparEstilos(estilos) {
    const out = {};
    Object.keys(PADRAO_FIXAS).forEach(id => {
        if (!estilos || !estilos[id]) return;
        const c = normalizarFixa(id, estilos[id]), p = normalizarFixa(id, null);
        if (CAMPOS.some(k => c[k] !== p[k])) out[id] = Object.fromEntries(CAMPOS.map(k => [k, c[k]]));
    });
    return out;
}

/** Camada fixa efetiva (padrão + alterações) */
export const camadaFixa = (estilos, id) => normalizarFixa(id, estilos && estilos[id]);
/** Estilo resolvido (estilo.js) para desenhar no mapa, na legenda e na tabela do card 1 */
export const estiloFixaDe = (estilos, id) => estiloDe(camadaFixa(estilos, id), 1);
export const nomeFixa = (estilos, id) => camadaFixa(estilos, id).nome;
export const legendaFixa = (estilos, id) => camadaFixa(estilos, id).legenda !== false;

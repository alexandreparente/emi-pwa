import { COR_RE, estiloResolvido } from '#nucleo/vector/estilo-camada.js';

/**
 * Estilo das camadas do layout (puro, sem DOM): o que é do papel e da ordem das camadas (cores automáticas, medidas em mm, camada
 * principal). Os padrões de traço e de ponto e os símbolos SVG são os comuns aos três apps (#nucleo/vector/estilo-camada.js).
 *
 * Camada = { padrao, ponto, cor, preenchimento, transparencia, transpTraco, transpPonto, largura, tamanho }:
 *   cor     cor do traço '#rrggbb' (atribuída ao criar a camada e editável; se faltar ou for inválida: a principal usa a cor da área do tema; as demais, a PALETA)
 *   largura        largura do traço em mm; vazio = padrão (0,4 na principal, 0,35 nas demais). Nos pontos, a do contorno (padrão LARGURA_PONTO)
 *   tamanho        (pontos) raio do símbolo em mm; vazio = TAMANHO_PONTO
 */

/** Cor da camada principal quando nada foi escolhido (a mesma cor de área padrão dos temas) */
export const COR_PRINCIPAL = '#e01b1b';
/** Cor de uma camada nova: a principal usa COR_PRINCIPAL; as demais, a primeira cor da PALETA que ainda não está em uso */
export function corNova(principal, usadas = []) {
    if (principal) return COR_PRINCIPAL;
    const em = new Set(usadas.map(c => String(c || '').toLowerCase()));
    return PALETA.find(c => !em.has(c)) || PALETA[usadas.length % PALETA.length];
}

/** Cores automáticas das camadas que não são a principal (a principal usa a cor da área do tema) */
export const PALETA = ['#f28c00', '#2e9e3e', '#1e88e5', '#8e24aa', '#00897b', '#6d4c41', '#d81b60', '#5c6bc0'];
/** Largura do traço (mm): da principal e das demais camadas quando nada foi escolhido */
export const LARGURA_PRINCIPAL = .4, LARGURA_OUTRAS = .35;
/** Pontos: raio padrão e largura padrão do contorno (mm) */
export const TAMANHO_PONTO = 1.1, LARGURA_PONTO = .15;
/** Raio válido do ponto (0,2 a 3 mm) ou null (= padrão) */
export const tamanhoValido = (v) => (v !== '' && v != null && isFinite(Number(v)) && Number(v) > 0 ? Math.min(3, Math.max(0.2, Number(v))) : null);
/** Largura válida (0,05 a 5 mm) ou null (= padrão da camada) */
export const larguraValida = (v) => (v !== '' && v != null && isFinite(Number(v)) && Number(v) > 0 ? Math.min(5, Math.max(0.05, Number(v))) : null);

/** Posição da camada para o estilo: 0 = principal; as demais contam 1, 2... na ordem da lista (pela paleta) */
export function idxEstilo(lista, c) {
    if (c.principal) return 0;
    let n = 0;
    for (const x of lista) { if (x === c) return n + 1; if (!x.principal) n++; }
    return n + 1;
}

/**
 * Estilo resolvido de uma camada.
 * @param {{padrao?:string, ponto?:string, cor?:string, preenchimento?:string, transparencia?:number, largura?:number}} c
 * @param {number} idx posição na lista de camadas (0 = principal)
 */
export function estiloDe(c, idx = 0) {
    const cor = COR_RE.test(c.cor || '') ? c.cor : (idx > 0 ? PALETA[(idx - 1) % PALETA.length] : '');
    const e = estiloResolvido({ ...c, cor, tamanho: tamanhoValido(c.tamanho) ?? TAMANHO_PONTO, larguraPonto: larguraValida(c.largura) ?? LARGURA_PONTO,
        largura: larguraValida(c.largura) ?? (idx > 0 ? LARGURA_OUTRAS : LARGURA_PRINCIPAL) });
    // sem cor escolhida, a principal segue a cor da área do tema
    return { ...e, stroke: e.stroke || 'var(--rp-area-stroke, #e01b1b)', fillPonto: e.fillPonto || 'var(--rp-area-stroke, #e01b1b)', fill: e.fill || 'var(--rp-area-fill, rgba(224, 27, 27, .14))' };
}

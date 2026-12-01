import { n3 } from '../util/texto.js';

/**
 * Estilo das camadas vetoriais (puro, sem DOM): tipos de geometria, padrões de traço e de ponto, cores e a
 * conversão do estilo de uma camada em atributos SVG. Quem desenha (mapa, legenda e a tabela do card 1) só
 * chama as funções daqui, então o aspecto de uma camada é o mesmo nos três lugares.
 *
 * Camada = { padrao, ponto, cor, preenchimento, transparencia }:
 *   padrao  padrão do traço de polígonos e linhas (PADROES.poligono / PADROES.linha)
 *   ponto   padrão do ponto (PADROES.ponto)
 *   cor     cor do traço '#rrggbb' (atribuída ao criar a camada e editável; se faltar ou for inválida: a principal usa a cor da área do tema; as demais, a PALETA)
 *   preenchimento  cor do preenchimento dos polígonos '#rrggbb'; vazio = a mesma cor do traço
 *   largura        largura do traço em mm; vazio = padrão (0,4 na principal, 0,35 nas demais)
 *   tamanho        (pontos) raio do símbolo em mm; vazio = TAMANHO_PONTO. Nos pontos, `largura` é a do contorno (padrão LARGURA_PONTO) e
 *                  `preenchimento` a cor de dentro (vazio = a cor do traço)
 *   transparencia  transparência do preenchimento, de 0 (opaco) a 100 (invisível) %; sem valor = TRANSP_PADRAO
 */
export const TIPOS_GEOM = [['poligono', 'Polígono'], ['linha', 'Linha'], ['ponto', 'Ponto']];

/** Padrões por tipo de geometria: [id, rótulo]. Num polígono, "Polígono…" preenche e "Somente contorno…" não. */
export const PADROES = {
    poligono: [
        ['poligono', 'Polígono preenchido (contorno contínuo)'],
        ['poligono-tracejado', 'Polígono preenchido (contorno tracejado)'],
        ['linha', 'Somente contorno contínuo'],
        ['tracejado', 'Somente contorno tracejado'],
        ['pontilhado', 'Somente contorno pontilhado'],
        ['tracoponto', 'Somente contorno traço e ponto']],
    linha: [
        ['linha', 'Linha contínua'],
        ['tracejado', 'Linha tracejada'],
        ['pontilhado', 'Linha pontilhada'],
        ['tracoponto', 'Linha traço e ponto']],
    ponto: [
        ['circulo', 'Círculo'], ['circulo-ponto', 'Círculo com ponto (centróide)'], ['quadrado', 'Quadrado'], ['triangulo', 'Triângulo'],
        ['losango', 'Losango'], ['cruz', 'Cruz'], ['estrela', 'Estrela']]
};

/** Cores automáticas das camadas que não são a principal (a principal usa a cor da área do tema) */
/** Cor da camada principal quando nada foi escolhido (a mesma cor de área padrão dos temas) */
export const COR_PRINCIPAL = '#e01b1b';
/** Cor de uma camada nova: a principal usa COR_PRINCIPAL; as demais, a primeira cor da PALETA que ainda não está em uso */
export function corNova(principal, usadas = []) {
    if (principal) return COR_PRINCIPAL;
    const em = new Set(usadas.map(c => String(c || '').toLowerCase()));
    return PALETA.find(c => !em.has(c)) || PALETA[usadas.length % PALETA.length];
}

export const PALETA = ['#f28c00', '#2e9e3e', '#1e88e5', '#8e24aa', '#00897b', '#6d4c41', '#d81b60', '#5c6bc0'];
export const COR_RE = /^#[0-9a-f]{6}$/i;
/** Transparência padrão do preenchimento (%): equivale ao antigo preenchimento com 16% de opacidade */
export const TRANSP_PADRAO = 84;
/** Largura do traço (mm): da principal e das demais camadas quando nada foi escolhido */
export const LARGURA_PRINCIPAL = .4, LARGURA_OUTRAS = .35;
/** Pontos: raio padrão e largura padrão do contorno (mm) */
export const TAMANHO_PONTO = 1.1, LARGURA_PONTO = .15;
/** Raio válido do ponto (0,2 a 3 mm) ou null (= padrão) */
export const tamanhoValido = (v) => (v !== '' && v != null && isFinite(Number(v)) && Number(v) > 0 ? Math.min(3, Math.max(0.2, Number(v))) : null);
/** Largura válida (0,05 a 5 mm) ou null (= padrão da camada) */
export const larguraValida = (v) => (v !== '' && v != null && isFinite(Number(v)) && Number(v) > 0 ? Math.min(5, Math.max(0.05, Number(v))) : null);
/** Transparência válida (0 a 100) ou o padrão */
export const transpValida = (v) => (v !== '' && v != null && isFinite(Number(v)) ? Math.min(100, Math.max(0, Math.round(Number(v)))) : TRANSP_PADRAO);

export const rotuloPadrao = (tipo, id) => ((PADROES[tipo] || []).find(([k]) => k === id) || [, id])[1];
export const padraoValido = (tipo, id) => (PADROES[tipo] || []).some(([k]) => k === id);
export const padraoInicial = (tipo) => ({ poligono: 'poligono', linha: 'linha', ponto: 'circulo' })[tipo] || 'poligono';
export const preenche = (padrao) => padrao === 'poligono' || padrao === 'poligono-tracejado';

/** Quais geometrias as feições têm: { poly, line, point } */
export function tiposDeFeicoes(features) {
    const t = { poly: false, line: false, point: false };
    (features || []).forEach(f => { if (f.kind === 'poly') t.poly = true; else if (f.kind === 'line') t.line = true; else if (f.kind === 'point') t.point = true; });
    return t;
}
/** Tipo que representa a camada: polígono, se tem; senão linha; senão ponto */
export const tipoDe = (tipos) => (tipos.poly ? 'poligono' : tipos.line ? 'linha' : 'ponto');

/** Padrões do traço em múltiplos da largura do traço (traço, vazio, ...): o desenho não muda de aspecto ao mudar a largura */
const DASH = { 'poligono-tracejado': [5, 2.5], tracejado: [5, 2.5], pontilhado: [.01, 2], tracoponto: [5, 1.75, .75, 1.75] };

function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/**
 * Estilo resolvido de uma camada.
 * @param {{padrao?:string, ponto?:string, cor?:string, preenchimento?:string, transparencia?:number, largura?:number}} c
 * @param {number} idx posição na lista de camadas (0 = principal)
 */
/** Posição da camada para o estilo: 0 = principal; as demais contam 1, 2... na ordem da lista (pela paleta) */
export function idxEstilo(lista, c) {
    if (c.principal) return 0;
    let n = 0;
    for (const x of lista) { if (x === c) return n + 1; if (!x.principal) n++; }
    return n + 1;
}

export function estiloDe(c, idx = 0) {
    const hex = COR_RE.test(c.cor || '') ? c.cor.toLowerCase() : (idx > 0 ? PALETA[(idx - 1) % PALETA.length] : '');
    const padrao = c.padrao || 'poligono';
    const corFill = COR_RE.test(c.preenchimento || '') ? c.preenchimento.toLowerCase() : hex;
    const alfa = Math.round((100 - transpValida(c.transparencia)) ) / 100;
    return {
        hex, padrao, ponto: c.ponto || 'circulo', tamanho: tamanhoValido(c.tamanho) ?? TAMANHO_PONTO, larguraPonto: larguraValida(c.largura) ?? LARGURA_PONTO,
        fillPonto: corFill || 'var(--rp-area-stroke, #e01b1b)', largura: larguraValida(c.largura) ?? (idx > 0 ? LARGURA_OUTRAS : LARGURA_PRINCIPAL),
        stroke: hex || 'var(--rp-area-stroke, #e01b1b)',
        fill: corFill ? rgba(corFill, alfa) : 'var(--rp-area-fill, rgba(224, 27, 27, .14))',
        preenche: preenche(padrao), dash: DASH[padrao] || null, cap: padrao === 'pontilhado' ? 'round' : 'butt'
    };
}

/** Valor do atributo style de um polígono ('poligono') ou de uma linha ('linha') */
export function estiloSvg(e, geom, escala = 1) {
    const fill = geom === 'poligono' && e.preenche ? e.fill : 'none';
    const w = e.largura * escala;
    return `fill:${fill};stroke:${e.stroke};stroke-width:${n3(w)}px;stroke-linejoin:round;stroke-linecap:${e.cap}${e.dash ? ';stroke-dasharray:' + e.dash.map(k => n3(k * w)).join(' ') : ''}`;
}

/** Símbolo de ponto (SVG) centrado em (x, y), com raio r em unidades do desenho */
export function pontoSvg(tipo, x, y, r, e) {
    const s = `fill:${e.fillPonto};stroke:${e.stroke};stroke-width:${n3(e.larguraPonto)}px;stroke-linejoin:round`;
    const P = (pts) => `<path style="${s}" d="M${pts.map(([a, b]) => n3(a) + ' ' + n3(b)).join('L')}Z"/>`;
    if (tipo === 'quadrado') return `<rect style="${s}" x="${n3(x - r)}" y="${n3(y - r)}" width="${n3(2 * r)}" height="${n3(2 * r)}"/>`;
    if (tipo === 'triangulo') return P([[x, y - r * 1.15], [x + r * 1.1, y + r * .85], [x - r * 1.1, y + r * .85]]);
    if (tipo === 'losango') return P([[x, y - r * 1.3], [x + r * 1.3, y], [x, y + r * 1.3], [x - r * 1.3, y]]);
    if (tipo === 'cruz') {
        const t = r * .42, R = r * 1.2;
        return P([[x - t, y - R], [x + t, y - R], [x + t, y - t], [x + R, y - t], [x + R, y + t], [x + t, y + t], [x + t, y + R], [x - t, y + R], [x - t, y + t], [x - R, y + t], [x - R, y - t], [x - t, y - t]]);
    }
    if (tipo === 'estrela') {
        const pts = [];
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * .5 : r * 1.35; pts.push([x + k * Math.cos(a), y + k * Math.sin(a)]); }
        return P(pts);
    }
    if (tipo === 'circulo-ponto') return `<circle style="${s}" cx="${n3(x)}" cy="${n3(y)}" r="${n3(r)}"/><circle style="fill:${e.stroke};stroke:none" cx="${n3(x)}" cy="${n3(y)}" r="${n3(r * .3)}"/>`;
    return `<circle style="${s}" cx="${n3(x)}" cy="${n3(y)}" r="${n3(r)}"/>`;
}

/**
 * Símbolo da camada para a legenda e para a tabela do card 1 (viewBox 8×4).
 * @param {string} geom 'poligono' | 'linha' | 'ponto'
 * @param {{largura?:string, altura?:string}} [tam] tamanho do SVG (padrão 8mm × 4mm)
 */
export function simboloSvg(e, geom, tam = {}) {
    const w = tam.largura || '8mm', h = tam.altura || '4mm';
    let corpo;
    if (geom === 'ponto') corpo = pontoSvg(e.ponto, 4, 2, Math.min(e.tamanho, 1.7), e);   // na legenda o símbolo cabe em 8×4: tamanhos maiores são reduzidos
    else if (geom === 'linha') corpo = `<line style="${estiloSvg(e, 'linha', 1.5)}" x1=".6" y1="2" x2="7.4" y2="2"/>`;
    else corpo = `<rect style="${estiloSvg(e, 'poligono', 1.2)}" x=".6" y=".6" width="6.8" height="2.8"/>`;
    return `<svg class="lg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 4" width="${w}" height="${h}" aria-hidden="true">${corpo}</svg>`;
}

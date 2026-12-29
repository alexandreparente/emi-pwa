import { n3 } from '../util/numeros.js';

/**
 * Estilo das camadas vetoriais, comum aos três apps (puro, sem DOM): tipos de geometria, padrões de traço e de ponto, e a conversão do
 * estilo de uma camada em atributos e símbolos SVG. O mapa, a legenda, a lista de camadas e a prévia das propriedades usam as funções
 * daqui, então o aspecto de uma camada é o mesmo em todos. A unidade das medidas (mm no papel, px na tela) é a de quem chama.
 *
 * Camada = { padrao, ponto, cor, preenchimento, transparencia, transpTraco, transpPonto, largura, tamanho }:
 *   padrao         padrão do traço de polígonos e linhas (PADROES.poligono / PADROES.linha)
 *   ponto          padrão do ponto (PADROES.ponto)
 *   cor            cor do traço '#rrggbb'
 *   preenchimento  cor do preenchimento dos polígonos e de dentro dos pontos '#rrggbb'; vazio = a mesma cor do traço
 *   transparencia  transparência do preenchimento dos polígonos, de 0 (opaco) a 100 (invisível) %; sem valor = TRANSP_PADRAO
 *   transpTraco, transpPonto   transparência do traço (e do contorno dos pontos) e a de dentro dos pontos (%); sem valor = 0
 *   largura, tamanho, larguraPonto   largura do traço, raio do ponto e largura do contorno dele, já com os padrões do app
 */

export const TIPOS_GEOM = [['poligono', 'Polígono'], ['linha', 'Linha'], ['ponto', 'Ponto']];

/** Padrões por tipo de geometria: [id, rótulo]. Num polígono, "Polígono…" preenche e "Somente contorno…" não. */
export const PADROES = {
    poligono: [
        ['poligono', 'Polígono preenchido (contorno contínuo)'],
        ['poligono-tracejado', 'Polígono preenchido (contorno tracejado)'],
        ['poligono-pontilhado', 'Polígono preenchido (contorno pontilhado)'],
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

export const COR_RE = /^#[0-9a-f]{6}$/i;
/** Transparência padrão do preenchimento (%): equivale ao antigo preenchimento com 16% de opacidade */
export const TRANSP_PADRAO = 84;
/** Transparência válida (0 a 100) ou o padrão */
export const transpValida = (v, padrao = TRANSP_PADRAO) => (v !== '' && v != null && isFinite(Number(v)) ? Math.min(100, Math.max(0, Math.round(Number(v)))) : padrao);

export const rotuloTipo = (tipo) => (TIPOS_GEOM.find(([k]) => k === tipo) || [, tipo])[1];
export const rotuloPadrao = (tipo, id) => ((PADROES[tipo] || []).find(([k]) => k === id) || [, id])[1];
export const padraoValido = (tipo, id) => (PADROES[tipo] || []).some(([k]) => k === id);
export const padraoInicial = (tipo) => ({ poligono: 'poligono', linha: 'linha', ponto: 'circulo' })[tipo] || 'poligono';
export const preenche = (padrao) => /^poligono/.test(padrao);

/** Quais geometrias as feições têm: { poly, line, point } */
export function tiposDeFeicoes(features) {
    const t = { poly: false, line: false, point: false };
    (features || []).forEach(f => { if (f.kind === 'poly') t.poly = true; else if (f.kind === 'line') t.line = true; else if (f.kind === 'point') t.point = true; });
    return t;
}
/** Tipo que representa a camada: polígono, se tem; senão linha; senão ponto */
export const tipoDe = (tipos) => (tipos.poly ? 'poligono' : tipos.line ? 'linha' : 'ponto');

/** Padrões do traço em múltiplos da largura do traço (traço, vazio, ...): o desenho não muda de aspecto ao mudar a largura */
export const TRACEJADOS = { 'poligono-tracejado': [5, 2.5], tracejado: [5, 2.5], 'poligono-pontilhado': [.01, 2], pontilhado: [.01, 2], tracoponto: [5, 1.75, .75, 1.75] };

/** Cor '#rrggbb' com opacidade a (0 a 1) */
export function corComAlfa(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/**
 * Estilo resolvido de uma camada, para desenhar. Sem cor válida, stroke, fill e fillPonto ficam vazios: quem chama põe os do tema.
 * @returns {{hex, padrao, ponto, tamanho, larguraPonto, fillPonto, largura, stroke, opacTraco, opacPonto, fill, preenche, dash, cap}}
 */
export function estiloResolvido(c) {
    const hex = COR_RE.test(c.cor || '') ? c.cor.toLowerCase() : '', padrao = c.padrao || 'poligono';
    const corFill = COR_RE.test(c.preenchimento || '') ? c.preenchimento.toLowerCase() : hex;
    return {
        hex, padrao, ponto: c.ponto || 'circulo', tamanho: c.tamanho, larguraPonto: c.larguraPonto, fillPonto: corFill, largura: c.largura,
        stroke: hex, opacTraco: 1 - transpValida(c.transpTraco, 0) / 100, opacPonto: 1 - transpValida(c.transpPonto, 0) / 100, fill: corFill && corComAlfa(corFill, (100 - transpValida(c.transparencia)) / 100),
        preenche: preenche(padrao), dash: TRACEJADOS[padrao] || null, cap: /pontilhado$/.test(padrao) ? 'round' : 'butt'
    };
}

/** Opacidade como atributo do style; a cheia não se escreve */
const opacidade = (nome, v) => (v < 1 ? `;${nome}-opacity:${n3(v)}` : '');

/** Valor do atributo style de um polígono ('poligono') ou de uma linha ('linha') */
export function estiloSvg(e, geom, escala = 1) {
    const fill = geom === 'poligono' && e.preenche ? e.fill : 'none';
    const w = e.largura * escala;
    return `fill:${fill};stroke:${e.stroke};stroke-width:${n3(w)}px;stroke-linejoin:round;stroke-linecap:${e.cap}${e.dash ? ';stroke-dasharray:' + e.dash.map(k => n3(k * w)).join(' ') : ''}${opacidade('stroke', e.opacTraco)}`;
}

/** Vértices [x, y] do contorno de um símbolo de ponto de raio r, em torno da origem; null no círculo */
export function contornoPonto(tipo, r) {
    if (tipo === 'quadrado') return [[-r, -r], [r, -r], [r, r], [-r, r]];
    if (tipo === 'triangulo') return [[0, -r * 1.15], [r * 1.1, r * .85], [-r * 1.1, r * .85]];
    if (tipo === 'losango') return [[0, -r * 1.3], [r * 1.3, 0], [0, r * 1.3], [-r * 1.3, 0]];
    if (tipo === 'cruz') {
        const t = r * .42, R = r * 1.2;
        return [[-t, -R], [t, -R], [t, -t], [R, -t], [R, t], [t, t], [t, R], [-t, R], [-t, t], [-R, t], [-R, -t], [-t, -t]];
    }
    if (tipo === 'estrela') return Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * .5 : r * 1.35; return [k * Math.cos(a), k * Math.sin(a)]; });
    return null;
}
/** Raio do ponto interno do símbolo "círculo com ponto", em relação ao do círculo */
export const RAIO_INTERNO = .3;

/** Símbolo de ponto (SVG) centrado em (x, y), com raio r em unidades do desenho */
export function pontoSvg(tipo, x, y, r, e) {
    const s = `fill:${e.fillPonto};stroke:${e.stroke};stroke-width:${n3(e.larguraPonto)}px;stroke-linejoin:round${opacidade('fill', e.opacPonto)}${opacidade('stroke', e.opacTraco)}`, pts = contornoPonto(tipo, r);
    if (pts) return `<path style="${s}" d="M${pts.map(([a, b]) => n3(x + a) + ' ' + n3(y + b)).join('L')}Z"/>`;
    return `<circle style="${s}" cx="${n3(x)}" cy="${n3(y)}" r="${n3(r)}"/>`
        + (tipo === 'circulo-ponto' ? `<circle style="fill:${e.stroke};stroke:none${opacidade('fill', e.opacTraco)}" cx="${n3(x)}" cy="${n3(y)}" r="${n3(r * RAIO_INTERNO)}"/>` : '');
}

/** A cor quase some no fundo branco da lista e da prévia? (claridade percebida acima de 90%: branco e quase branco) */
const corClara = (hex) => [.299, .587, .114].reduce((t, p, i) => t + p * parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16), 0) > 230;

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
    return `<svg class="lg${corClara(e.hex) ? ' lg-claro' : ''}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 4" width="${w}" height="${h}" aria-hidden="true">${corpo}</svg>`;
}

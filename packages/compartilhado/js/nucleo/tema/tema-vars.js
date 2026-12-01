/**
 * Motor dos temas (funções puras, sem DOM): conversões de valores CSS usadas pelos campos do editor e a leitura e a escrita
 * do CSS de um tema. Os campos em si (grupos, rótulos, tipos, padrões) são dados do aplicativo: veja `modeloDeTema`.
 *
 * Um tema é um CSS com uma regra `.rpage[data-theme="id"]` que define variáveis `--rp-*` (o `report.css` do aplicativo
 * decide onde cada uma é usada) e, se quiser, regras extras (decorações com ::before e ::after), preservadas ao salvar.
 *
 * Cada campo: { v: nome da variável, rot: descrição, tipo, obrig?, padrao? }. Tipos: fonte, cor (transp: aceita "sem cor"),
 * coralfa, borda, medida (mm; `un: 'px'` para o SVG do mapa), padding (1 a 4 medidas em mm), tamanho (pt), numero,
 * texto, sel (opcoes). Os campos sem `obrig` são opcionais: vazios, não entram no CSS.
 */

/**
 * Modelo de tema de um aplicativo a partir dos seus grupos: { id, nome, vars: [campo] }.
 * @returns {{ GRUPOS, TODAS, obrigatorias: string[], valoresIniciais: () => object, gerarTemaCss: (id, valores, extras?) => string }}
 */
export function modeloDeTema(grupos, { aplicativo }) {
    const TODAS = grupos.flatMap(g => g.vars);
    const ids = new Set();
    TODAS.forEach(x => { if (ids.has(x.v)) throw new Error('Campo de tema repetido: ' + x.v); ids.add(x.v); });
    return {
        GRUPOS: grupos,
        TODAS,
        obrigatorias: TODAS.filter(x => x.obrig).map(x => x.v),
        /** Valores iniciais de um tema novo: só as variáveis obrigatórias */
        valoresIniciais: () => Object.fromEntries(TODAS.filter(x => x.obrig || x.tipo === 'tamanho').map(x => [x.v, x.tipo === 'tamanho' ? x.padrao + 'pt' : String(x.padrao)])),
        /** Monta o CSS do tema: a regra de variáveis (só as preenchidas) e, depois, as regras extras preservadas */
        gerarTemaCss(id, valores, extras = '') {
            const linhas = TODAS.filter(x => valores[x.v] != null && String(valores[x.v]).trim() !== '').map(x => `    ${x.v}: ${String(valores[x.v]).trim()};`);
            return `/* Tema criado no editor de temas do ${aplicativo}. */\n.rpage[data-theme="${id}"] {\n${linhas.join('\n')}\n}\n${extras ? '\n' + extras + '\n' : ''}`;
        }
    };
}

/** "#rrggbb", "#rgb", "rgb()" ou "rgba()" → { hex, a } (a de 0 a 1); outro valor (nome, transparent) → null */
export function lerCor(texto) {
    const t = String(texto || '').trim().toLowerCase();
    let m = t.match(/^#([0-9a-f]{3})$/);
    if (m) return { hex: '#' + [...m[1]].map(c => c + c).join(''), a: 1 };
    m = t.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/);
    if (m) return { hex: '#' + m[1], a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
    m = t.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
    if (m) {
        const h = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
        const a = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
        return { hex: '#' + h(m[1]) + h(m[2]) + h(m[3]), a: Math.max(0, Math.min(1, a)) };
    }
    return null;
}

/** { hex, a } → "#rrggbb" (opaca) ou "rgba(r, g, b, a)" */
export function escreverCor({ hex, a }) {
    if (a >= 0.995) return hex;
    const n = (i) => parseInt(hex.slice(i, i + 2), 16);
    return `rgba(${n(1)}, ${n(3)}, ${n(5)}, ${Number(a.toFixed(2))})`;
}

/** Medidas de 1 a 4 valores em mm (atalho do CSS) → [cima, direita, baixo, esquerda] ou null */
export function lerPadding(texto) {
    const t = String(texto || '').trim().split(/\s+/).filter(Boolean);
    if (!t.length || t.length > 4) return null;
    const n = t.map(x => /^-?[\d.]+(mm)?$/.test(x) ? parseFloat(x) : NaN);
    if (n.some(Number.isNaN)) return null;
    return [n[0], n[1] ?? n[0], n[2] ?? n[0], n[3] ?? n[1] ?? n[0]];
}
export function escreverPadding([a, b, c, d]) {
    const f = (x) => (x === 0 ? '0' : Number(x.toFixed(2)) + 'mm');
    return a === b && b === c && c === d ? f(a) : [a, b, c, d].map(f).join(' ');
}

/** ".3mm solid #333" → { w, estilo, cor }; outro formato → null */
export function lerBorda(texto) {
    if (/^0(mm)?\s+\w+\s+transparent$/i.test(String(texto || '').trim())) return { w: 0, estilo: 'solid', cor: { hex: '#111111', a: 1 } };
    const m = String(texto || '').trim().match(/^([\d.]+)(?:mm)?\s+(solid|dashed|dotted|double)\s+(.+)$/i);
    const cor = m && lerCor(m[3]);
    return cor ? { w: parseFloat(m[1]), estilo: m[2].toLowerCase(), cor } : null;
}

export const escreverBorda = ({ w, estilo, cor }) => `${Number(w.toFixed(2))}mm ${estilo} ${escreverCor(cor)}`;

/** "11pt" → { pt } */
export function lerTamanho(texto) {
    const m = String(texto || '').trim().match(/^([\d.]+)pt$/);
    return m ? { pt: parseFloat(m[1]) } : null;
}
export const escreverTamanho = ({ pt }) => `${pt}pt`;

const REGRA = /([^{}]*)\{([^{}]*)\}/g;
const semComentarios = (css) => String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');

/** Lê o CSS de um tema: { valores: {--rp-x: valor}, extras: "regras que não são a de variáveis" } */
export function lerTemaCss(css, id) {
    const raiz = `.rpage[data-theme="${id}"]`, valores = {}, extras = [];
    for (const m of semComentarios(css).matchAll(REGRA)) {
        const sel = m[1].trim().replace(/'/g, '"');
        if (sel === raiz) m[2].split(';').forEach(d => { const p = d.match(/^\s*(--rp-[\w-]+)\s*:\s*([\s\S]+?)\s*$/); if (p) valores[p[1]] = p[2]; });
        else extras.push(m[1].trim() + ' {' + m[2].replace(/\s+$/, '') + '\n}');
    }
    return { valores, extras: extras.join('\n\n') };
}

export const idDoNome = (nome) => 'u-' + (String(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'tema');

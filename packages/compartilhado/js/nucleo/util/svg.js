/**
 * Utilitários para SVG de logotipos e de setas de norte (funções puras, sem DOM). Também guarda as regras de
 * segurança e de formato do SVG, num lugar só: o catálogo do usuário, as galerias e os cartões usam estas funções.
 */

/** Tamanho máximo, em caracteres, de um SVG enviado pelo usuário */
export const SVG_MAX_BYTES = 512 * 1024;

/** O texto parece ser um SVG? */
export function isSvgText(text) {
    return /<svg[\s>]/i.test(text);
}

/** Conteúdo ativo que não pode estar num SVG (scripts, foreignObject, manipuladores on*, javascript:) */
const CONTEUDO_ATIVO = /<script|<foreignObject|\son[a-z]+\s*=|javascript:/i;

/** O SVG tem conteúdo ativo? */
export const svgTemConteudoAtivo = (text) => CONTEUDO_ATIVO.test(text);

/**
 * Motivo pelo qual um texto não serve como SVG de logotipo ou de seta de norte, ou '' se serve:
 * precisa ser SVG, caber em `maxBytes`, declarar `xmlns` e `viewBox` e não ter conteúdo ativo.
 */
export function svgProblem(text, maxBytes = SVG_MAX_BYTES) {
    if (typeof text !== 'string' || !isSvgText(text)) return 'o arquivo não é um SVG.';
    if (text.length > maxBytes) return 'o SVG é maior que ' + maxBytes / 1024 + ' KB.';
    const root = (text.match(/<svg\b[^>]*>/i) || [''])[0];
    if (!/\sxmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(root)) return 'o SVG precisa declarar xmlns="http://www.w3.org/2000/svg".';
    if (!/\sviewBox\s*=/i.test(root)) return 'o SVG precisa ter viewBox.';
    if (svgTemConteudoAtivo(text)) return 'o SVG não pode ter scripts nem conteúdo ativo.';
    return '';
}

/**
 * Tamanho intrínseco de um SVG (para a proporção do logotipo): usa o viewBox e, se não houver,
 * width/height em unidades absolutas. Sem nenhum dos dois, assume um quadrado.
 * @param {string} text Conteúdo do arquivo SVG
 * @returns {{width: number, height: number}}
 */
export function svgIntrinsicSize(text) {
    const root = (text.match(/<svg\b[^>]*>/i) || [''])[0];
    const vb = root.match(/\sviewBox\s*=\s*["']\s*([-+\d.eE]+)[\s,]+([-+\d.eE]+)[\s,]+([-+\d.eE]+)[\s,]+([-+\d.eE]+)\s*["']/);
    if (vb) {
        const w = parseFloat(vb[3]), h = parseFloat(vb[4]);
        if (w > 0 && h > 0) return { width: w, height: h };
    }
    const dim = (name) => {
        const m = root.match(new RegExp('\\s' + name + '\\s*=\\s*["\']\\s*([\\d.]+)\\s*([a-z%]*)'));
        return m && m[2] !== '%' ? parseFloat(m[1]) : 0;
    };
    const w = dim('width'), h = dim('height');
    return w > 0 && h > 0 ? { width: w, height: h } : { width: 100, height: 100 };
}

/** SVG como data URL (percent-encoding: funciona em <img> e é gravado nas definições) */
export function svgToDataUrl(text) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
}

/** Texto de um data URL de SVG (percent-encoding ou base64) */
export function svgFromDataUrl(url) {
    const comma = url.indexOf(',');
    const head = url.slice(0, comma), body = url.slice(comma + 1);
    return /;base64/i.test(head) ? atob(body) : decodeURIComponent(body);
}

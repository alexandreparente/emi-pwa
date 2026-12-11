/**
 * Leitor XML mínimo (sem DOM), suficiente para KML. Roda no navegador e no Node, por isso os
 * testes não dependem de jsdom. Não valida: marcação malformada gera erro.
 * @returns {{tag:string, attrs:object, children:object[], text:string}} nó raiz (sintético)
 */
const TOKEN = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
const ATTR = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENT[e] ?? m;
});
const local = (t) => t.slice(t.indexOf(':') + 1);

/** Converte um elemento do DOM para o mesmo formato de nó do leitor próprio */
function fromDom(el) {
    const attrs = {};
    for (const a of el.attributes) attrs[a.localName] = a.value;
    const node = { tag: el.localName, attrs, children: [], text: '' };
    el.childNodes.forEach(c => {
        if (c.nodeType === 1) node.children.push(fromDom(c));
        else if (c.nodeType === 3 || c.nodeType === 4) node.text += c.nodeValue;
    });
    return node;
}

/**
 * Lê o XML. No navegador usa o DOMParser nativo (como o EMIPhoto: tolera codificações, entidades e
 * variações de KML); onde não há DOM (Node, testes) usa o leitor próprio abaixo.
 */
export function parseXml(text) {
    text = String(text).replace(/^\uFEFF/, '');
    if (typeof DOMParser !== 'undefined') {
        const doc = new DOMParser().parseFromString(text, 'application/xml');
        if (doc.getElementsByTagName('parsererror').length || !doc.documentElement) throw new Error('arquivo XML/KML inválido');
        return { tag: '#root', attrs: {}, children: [fromDom(doc.documentElement)], text: '' };
    }
    return parseXmlSimples(text);
}

export function parseXmlSimples(text) {
    const root = { tag: '#root', attrs: {}, children: [], text: '' };
    const stack = [root];
    let m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(text))) {
        const top = stack[stack.length - 1];
        if (m[1] !== undefined) { top.text += m[1]; continue; }
        if (m[6] !== undefined) { top.text += decode(m[6]); continue; }
        if (m[3] === undefined) continue;                       // comentário, declaração, DOCTYPE
        if (m[2] === '/') {
            if (stack.length < 2 || top.tag !== local(m[3])) throw new Error('XML malformado: </' + m[3] + '>');
            stack.pop();
            continue;
        }
        const attrs = {};
        let a;
        ATTR.lastIndex = 0;
        while ((a = ATTR.exec(m[4]))) attrs[local(a[1])] = decode(a[2] ?? a[3]);
        const node = { tag: local(m[3]), attrs, children: [], text: '' };
        top.children.push(node);
        if (!m[5]) stack.push(node);
    }
    if (stack.length !== 1) throw new Error('XML malformado: elemento não fechado');
    return root;
}

/** Primeiro filho direto com a tag */
export const child = (n, tag) => n.children.find(c => c.tag === tag) || null;
/** Todos os descendentes com a tag (busca em profundidade) */
export function descendants(n, tag, out = []) {
    n.children.forEach(c => { if (c.tag === tag) out.push(c); descendants(c, tag, out); });
    return out;
}
/** Texto de um filho direto, sem espaços nas pontas */
export const textOf = (n, tag) => { const c = n && child(n, tag); return c ? c.text.trim() : ''; };

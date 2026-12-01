/**
 * Fórmulas de banda das composições (ex.: "(nir - red) / (nir + red)"). A política de segurança (CSP) do aplicativo proíbe eval e new Function:
 * a fórmula é lida por um analisador próprio e vira uma árvore de funções. Aceita números, nomes de banda (letras,
 * dígitos e _; o nome comum do STAC, como nir, ou o do recurso, como B08), + - * /, parênteses e sinal negativo.
 *
 *   const f = analisarFormula('(nir - red) / (nir + red)');
 *   f = { ok: true, nomes: ['nir', 'red'], avaliar: (valores) => número }   ou   { ok: false, erro: 'mensagem' }
 *
 * `avaliar` recebe { nome: número } e devolve o resultado (divisão por zero dá NaN, que vira transparente).
 */

const MAX_TEXTO = 200;

function tokens(texto) {
    const out = [], re = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|([A-Za-z_][A-Za-z0-9_]*)|([-+*/()]))/y;
    let pos = 0;
    while (pos < texto.length) {
        if (/^\s*$/.test(texto.slice(pos))) break;
        re.lastIndex = pos;
        const m = re.exec(texto);
        if (!m) throw new Error(`caractere inválido na posição ${pos + 1}: "${texto.slice(pos).trim()[0]}"`);
        out.push(m[1] !== undefined ? { t: 'num', v: Number(m[1]) } : m[2] !== undefined ? { t: 'nome', v: m[2] } : { t: m[3] });
        pos = re.lastIndex;
    }
    return out;
}

export function analisarFormula(texto) {
    const fonte = String(texto == null ? '' : texto).trim();
    if (!fonte) return { ok: false, erro: 'Informe a fórmula.' };
    if (fonte.length > MAX_TEXTO) return { ok: false, erro: `A fórmula tem mais de ${MAX_TEXTO} caracteres.` };
    let ts;
    try { ts = tokens(fonte); } catch (e) { return { ok: false, erro: 'Fórmula: ' + e.message + '.' }; }
    let i = 0;
    const nomes = new Set();
    const ver = () => ts[i] || { t: 'fim' };
    const pegar = (t) => { if (ver().t !== t) throw new Error(t === ')' ? 'falta fechar um parêntese' : `esperava "${t}"`); i++; };
    // expressão = termo (( + | - ) termo)* ; termo = fator (( * | / ) fator)* ; fator = - fator | número | nome | ( expressão )
    function fator() {
        const tk = ver();
        if (tk.t === '-') { i++; const f = fator(); return (v) => -f(v); }
        if (tk.t === '+') { i++; return fator(); }
        if (tk.t === 'num') { i++; return () => tk.v; }
        if (tk.t === 'nome') { i++; nomes.add(tk.v); return (v) => v[tk.v]; }
        if (tk.t === '(') { i++; const e = expressao(); pegar(')'); return e; }
        throw new Error(tk.t === 'fim' ? 'a fórmula termina antes da hora' : `"${tk.t}" fora de lugar`);
    }
    function termo() {
        let a = fator();
        while (ver().t === '*' || ver().t === '/') {
            const op = ver().t; i++; const b = fator(), x = a;
            a = op === '*' ? (v) => x(v) * b(v) : (v) => { const d = b(v); return d === 0 ? NaN : x(v) / d; };
        }
        return a;
    }
    function expressao() {
        let a = termo();
        while (ver().t === '+' || ver().t === '-') {
            const op = ver().t; i++; const b = termo(), x = a;
            a = op === '+' ? (v) => x(v) + b(v) : (v) => x(v) - b(v);
        }
        return a;
    }
    try {
        const avaliar = expressao();
        if (i < ts.length) throw new Error(`"${ts[i].t === 'nome' || ts[i].t === 'num' ? ts[i].v : ts[i].t}" fora de lugar`);
        if (!nomes.size) throw new Error('use ao menos uma banda');
        return { ok: true, nomes: [...nomes], avaliar };
    } catch (e) { return { ok: false, erro: 'Fórmula: ' + e.message + '.' }; }
}

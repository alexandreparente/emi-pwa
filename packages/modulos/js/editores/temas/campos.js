import { escreverBorda, escreverCor, escreverPadding, escreverTamanho, lerBorda, lerCor, lerPadding, lerTamanho } from '../../nucleo/tema/tema-vars.js';
import { FONTES } from '../../nucleo/tema/tema-listas.js';
import { criarCor } from '../../../componentes/govbr-ds-mod/cor/cor.js';
import { sincronizarSelect } from '../../../componentes/govbr-ds-mod/select/select.js';
import { criar } from '../../../componentes/dom.js';

/**
 * Campos do editor de temas: um construtor por tipo de variável (`tipo` em nucleo/tema/tema-vars.js). Cada um devolve
 * `{ el, ler(), gravar(valor) }`: o elemento, a leitura do valor CSS e a escrita a partir de um valor CSS.
 * Todos usam componentes do DS (br-input, br-select, br-checkbox), o campo numérico e o seletor de cor de
 * componentes/govbr-ds-mod. Os <select> precisam de initSelects() depois de entrarem na página.
 */
let seq = 0;
const uid = (p) => `${p}-${++seq}`;

/** Campo numérico compacto (br-input small) com largura própria */
function num(min, max, passo, larg, rotulo) {
    const id = uid('tn');
    const w = criar('div', 'br-input small tema-n');
    if (larg) w.style.width = larg;
    const i = criar('input'); i.id = id; i.type = 'number'; i.min = min; i.max = max; i.step = passo;
    if (rotulo) { const l = criar('label', null, rotulo); l.htmlFor = id; w.append(l); } else i.setAttribute('aria-label', 'Valor');
    w.append(i);
    return { el: w, input: i };
}

/** Select do DS sem rótulo visível: `rotulo` é só o nome acessível */
function select(opcoes, rotulo, classe = '') {
    const w = criar('div', 'select-field tema-sel ' + classe);
    const s = criar('select'); s.id = uid('ts'); s.dataset.brSelect = ''; s.setAttribute('aria-label', rotulo);
    opcoes.forEach(([v, n]) => s.append(new Option(n, v)));
    w.append(s);
    return { el: w, select: s };
}

const valorSel = (s, v, padrao) => { s.value = [...s.options].some(o => o.value === v) ? v : padrao; sincronizarSelect(s); };

export const TIPOS = {
    fonte(x) {
        const { el, select: s } = select(FONTES.map(([n, v]) => [v, n]), x.rot);
        return {
            el,
            ler: () => s.value,
            gravar: (v) => { if (![...s.options].some(o => o.value === v)) s.append(new Option('Personalizada', v)); s.value = v; sincronizarSelect(s); }
        };
    },
    cor(x) {
        const c = criarCor({ rotulo: x.rot });
        if (!x.transp) return { el: c, ler: () => c.value, gravar: (v) => { const k = lerCor(v); c.value = k ? k.hex : x.padrao || '#ffffff'; } };
        const g = criar('span', 'tema-grupo'), id = uid('tc');
        const w = criar('div', 'br-checkbox small'), t = criar('input'), l = criar('label', null, 'sem cor');
        t.type = 'checkbox'; t.id = id; l.htmlFor = id; w.append(t, l);
        g.append(c, w);
        c.addEventListener('input', () => { t.checked = false; });
        return { el: g, ler: () => (t.checked ? 'transparent' : c.value), gravar: (v) => { const k = lerCor(v); t.checked = /^transparent$/i.test(String(v).trim()); c.value = k ? k.hex : x.padrao || '#ffffff'; } };
    },
    coralfa(x) {
        const c = criarCor({ rotulo: x.rot }), a = num(0, 100, 1, '5.5rem'), g = criar('span', 'tema-grupo');
        g.append(c, a.el);
        return { el: g, ler: () => escreverCor({ hex: c.value, a: 1 - Math.min(100, Math.max(0, Number(a.input.value) || 0)) / 100 }), gravar: (v) => { const k = lerCor(v) || { hex: '#000000', a: 1 }; c.value = k.hex; a.input.value = Math.round((1 - k.a) * 100); } }   // o campo mostra TRANSPARÊNCIA (%), como nas camadas; o CSS guarda a opacidade;
    },
    borda(x) {
        const w = num(0, 5, 0.05, '5.5rem'), e = select([['solid', 'contínua'], ['dashed', 'tracejada'], ['dotted', 'pontilhada'], ['double', 'dupla']], 'Estilo da borda', 'tema-sel-p'), c = criarCor({ rotulo: x.rot }), g = criar('span', 'tema-grupo');
        g.append(w.el, e.el, c);
        return {
            el: g,
            // Largura 0: com `padrao` (o papel já desenha a linha sem o tema), vira "sem linha" explícito; sem `padrao`
            // (o papel não desenha nada sem o tema), a variável sai do CSS, e outra variável (ex.: a das linhas da tabela) continua valendo
            ler: () => (Number(w.input.value) > 0 ? escreverBorda({ w: Number(w.input.value), estilo: e.select.value, cor: { hex: c.value, a: 1 } }) : (x.padrao ? '0 solid transparent' : '')),
            // Variável ainda não definida: o campo mostra o que o papel faz sem ela (`padrao`) ou, se não desenha nada, largura 0
            gravar: (v) => { const b = lerBorda(v) || { w: 0, estilo: 'solid', cor: { hex: '#111111', a: 1 } }; w.input.value = b.w; e.select.value = b.estilo; sincronizarSelect(e.select); c.value = b.cor.hex; }
        };
    },
    medida(x) {
        const n = num(0, 20, 0.1, '6rem'), g = criar('span', 'tema-grupo'), un = x.un || 'mm';   // 'px': unidade do SVG do mapa, que equivale a 1 mm no papel
        g.append(n.el);
        return { el: g, ler: () => `${Number(n.input.value) || 0}${un}`, gravar: (v) => { n.input.value = parseFloat(v) || 0; } };
    },
    numero(x) {
        const def = x.padrao || 1.25, n = num(0.8, 3, 0.05, '6rem');
        return { el: n.el, ler: () => String(Number(n.input.value) || def), gravar: (v) => { n.input.value = parseFloat(v) || def; } };
    },
    texto(x) {
        const w = criar('div', 'br-input small tema-t'), i = criar('input');
        i.type = 'text'; i.setAttribute('aria-label', x.rot); i.maxLength = 120; w.append(i);
        return { el: w, ler: () => i.value.trim(), gravar: (v) => { i.value = v; } };
    },
    padding() {
        const ns = ['cima', 'dir.', 'baixo', 'esq.'].map(r => num(0, 20, 0.1, '5rem', r)), g = criar('span', 'tema-grupo');
        ns.forEach(n => g.append(n.el));
        return { el: g, ler: () => escreverPadding(ns.map(n => Number(n.input.value) || 0)), gravar: (v) => { (lerPadding(v) || [0, 0, 0, 0]).forEach((x, i) => { ns[i].input.value = x; }); } };
    },
    tamanho(x) {
        const def = x.padrao, n = num(3, 60, 0.1, '6rem'), g = criar('span', 'tema-grupo');
        g.append(n.el);
        return { el: g, ler: () => escreverTamanho({ pt: Number(n.input.value) || def }), gravar: (v) => { n.input.value = (lerTamanho(v) || { pt: def }).pt; } };
    },
    sel(x) {
        const { el, select: s } = select(x.opcoes, x.rot);
        return { el, ler: () => s.value, gravar: (v) => valorSel(s, v, x.opcoes[0][0]) };
    }
};

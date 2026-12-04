/**
 * Teclado virtual: o campo em foco fica à vista, acima do teclado.
 *  - Android (Chrome): a meta viewport do app.html tem interactive-widget=resizes-content, então a página encolhe quando o
 *    teclado abre; falta só rolar o campo para dentro da área que sobrou.
 *  - iPhone (Safari): o teclado sempre passa por cima da página; a área visível é a do VisualViewport (window.visualViewport).
 * Ao focar um campo editável (input de texto ou número, textarea, select, contenteditable) e quando a área visível muda
 * (evento resize do VisualViewport, ao abrir o teclado), se o campo está fora da área visível, rola os contêineres em que ele
 * está (a tabela de atributos, o painel, a janela) e, se ainda faltar, a página, até o campo ficar no meio da área visível.
 * Campo já visível não mexe em nada (no computador, sem efeito). Sem VisualViewport, a área visível é a janela.
 * Recebe: nada. Devolve: nada.
 */
const EDITAVEL = 'input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=file]):not([type=button]):not([type=submit]), textarea, select, [contenteditable="true"]';
const MARGEM = 8;              // px de folga entre o campo e a borda da área visível
const ESPERA_TECLADO = 350;    // ms: o teclado abre com animação; mede de novo depois dela

/** Área visível, em coordenadas da janela (as do getBoundingClientRect) */
function areaVisivel() {
    const vv = globalThis.visualViewport;
    return vv ? { topo: vv.offsetTop, base: vv.offsetTop + vv.height } : { topo: 0, base: innerHeight };
}

/** Quanto o campo precisa subir (+) ou descer (-) para ficar no meio da área visível; 0 se já está à vista */
function deslocamento(e) {
    const r = e.getBoundingClientRect(), a = areaVisivel();
    if (r.top >= a.topo + MARGEM && r.bottom <= a.base - MARGEM) return 0;
    return (r.top + r.height / 2) - (a.topo + a.base) / 2;
}

const rolavel = (el) => { const o = getComputedStyle(el).overflowY; return (o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight; };

/** Rola os contêineres do campo, de dentro para fora, e por fim a página, até o campo ficar à vista */
function mostrar(e) {
    for (let el = e.parentElement; el && el !== document.body; el = el.parentElement) {
        const d = deslocamento(e);
        if (!d) return;
        if (rolavel(el)) el.scrollTop += d;
    }
    const d = deslocamento(e);
    if (d) scrollBy(0, d);
}

export function iniciarTeclado() {
    let quadro = 0;
    const agendar = () => {
        cancelAnimationFrame(quadro);
        quadro = requestAnimationFrame(() => {
            const e = document.activeElement;
            if (e && e.matches && e.matches(EDITAVEL)) mostrar(e);
        });
    };
    document.addEventListener('focusin', (ev) => {
        if (!ev.target.matches || !ev.target.matches(EDITAVEL)) return;
        agendar();
        setTimeout(agendar, ESPERA_TECLADO);
    });
    if (globalThis.visualViewport) globalThis.visualViewport.addEventListener('resize', agendar);
}

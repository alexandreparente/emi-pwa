/**
 * Dica (tooltip) própria para todo elemento com o atributo `title`.
 *
 * A dica nativa do navegador segue o tema do sistema e, sobre as janelas e o fundo claro da interface, aparece com
 * texto branco em fundo transparente (ilegível). Este componente mostra no lugar uma dica com texto preto em fundo
 * branco: ao passar o mouse (ou dar foco por teclado), o `title` é guardado em `data-dica` e retirado para o
 * navegador não mostrar a dele; ao sair, o `title` volta (leitores de tela continuam lendo o nome do botão).
 *
 * Uso: nenhum, vale para toda a página, inclusive elementos criados depois. A dica é posta dentro da janela
 * (<dialog>) aberta, se houver, senão no body, para ficar na frente de tudo. Some ao imprimir (beforeprint e @media print).
 */
const ATRASO = 350;
let dica = null, alvo = null, timer = null;

function esconder() {
    clearTimeout(timer); timer = null;
    if (dica) dica.hidden = true;
    if (alvo) { if (alvo.dataset.dica != null) { alvo.setAttribute('title', alvo.dataset.dica); delete alvo.dataset.dica; } alvo = null; }
}

function mostrar(el) {
    if (alvo !== el || el.dataset.dica == null) return;
    if (!dica) { dica = document.createElement('div'); dica.className = 'dica-tooltip'; dica.setAttribute('role', 'tooltip'); }
    const pai = el.closest('dialog[open]') || document.body;
    if (dica.parentNode !== pai) pai.appendChild(dica);
    const [t1, ...resto] = el.dataset.dica.split('\n');
    dica.textContent = '';
    const s = document.createElement('strong'); s.textContent = t1; dica.append(s);
    resto.forEach(l => { const d = document.createElement('div'); d.textContent = l; dica.append(d); });
    dica.hidden = false;
    // posição: abaixo do elemento (ou acima, se não couber), dentro da janela
    const r = el.getBoundingClientRect(), w = dica.offsetWidth, h = dica.offsetHeight;
    dica.style.left = Math.max(4, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 4)) + 'px';
    dica.style.top = (r.bottom + 6 + h > innerHeight ? Math.max(4, r.top - h - 6) : r.bottom + 6) + 'px';
}

function entrar(e) {
    const el = e.target.closest && e.target.closest('[title]');
    if (!el || el === alvo) return;
    const t = el.getAttribute('title');
    if (!t || !t.trim()) return;
    esconder();
    alvo = el; el.dataset.dica = t; el.removeAttribute('title');
    timer = setTimeout(() => mostrar(el), ATRASO);
}

function sair(e) {
    if (!alvo) return;
    if (e.type === 'mouseout' && e.relatedTarget && alvo.contains(e.relatedTarget)) return;
    esconder();
}

export function iniciarTooltip() {
    document.addEventListener('mouseover', entrar, true);
    document.addEventListener('focusin', entrar, true);
    document.addEventListener('mouseout', sair, true);
    document.addEventListener('focusout', sair, true);
    ['mousedown', 'keydown', 'scroll', 'wheel'].forEach(ev => document.addEventListener(ev, esconder, true));
    // ao imprimir, a dica do botão que chamou a impressão (ainda com foco) não fica na tela nem no papel
    addEventListener('beforeprint', esconder);
}

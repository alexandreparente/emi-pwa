/**
 * Dica (tooltip) própria para todo elemento com o atributo `title`.
 *
 * A dica nativa do navegador segue o tema do sistema e, sobre as janelas e o fundo claro da interface, aparece com
 * texto branco em fundo transparente (ilegível). Este componente mostra no lugar uma dica com texto preto em fundo
 * branco: ao parar o MOUSE sobre o elemento (ou dar foco pelo TECLADO, :focus-visible), o `title` é guardado em
 * `data-dica` e retirado para o navegador não mostrar a dele; ao sair, o `title` volta (leitores de tela continuam lendo
 * o nome do botão).
 *
 * Nunca aparece: em tela pequena (TELA_PEQUENA, até 991,98 px: celular e tablet; nem com `data-dica-sempre`), no toque ou na caneta (o toque não tem "passar por cima"; o celular emula mouseover e foco a cada toque),
 * depois de um clique no próprio elemento (só volta ao sair e entrar de novo), em campos de texto e listas (input,
 * textarea, select: não cobre o que se digita) e fora da janela (<dialog>) aberta, quando há uma (não fica sobre ela).
 *
 * Uso: nenhum, vale para toda a página, inclusive elementos criados depois. A dica é posta dentro da janela
 * (<dialog>) aberta, se houver, senão no body, para ficar na frente de tudo. Some ao imprimir (beforeprint e @media print).
 * Recebe (opcional): { ativo() }: falso = as dicas não aparecem (o `title` continua guardado ao passar o mouse, para a
 * dica do navegador também não sair); um elemento com `data-dica-sempre` mostra a dica mesmo assim (informação que só
 * está nela). Sem opção, sempre ativo. Devolve: nada.
 */
import { TELA_PEQUENA } from '../../painel-alternar.js';

const ATRASO = 350;
const CAMPOS = 'input:not([type=checkbox]):not([type=radio]):not([type=button]), textarea, select, [contenteditable]';
let dica = null, alvo = null, timer = null, clicado = null;
let ativo = () => true;

function esconder() {
    clearTimeout(timer); timer = null;
    if (dica) dica.hidden = true;
    if (alvo) { if (alvo.dataset.dica != null) { alvo.setAttribute('title', alvo.dataset.dica); delete alvo.dataset.dica; } alvo = null; }
}

function mostrar(el) {
    if (alvo !== el || el.dataset.dica == null) return;
    const janela = document.querySelector('dialog[open]');
    if (janela && !janela.contains(el)) return;   // não fica sobre a janela aberta
    if (!dica) { dica = document.createElement('div'); dica.className = 'dica-tooltip'; dica.setAttribute('role', 'tooltip'); }
    const pai = janela || document.body;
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

function entrar(el) {
    if (!el || el === alvo || el === clicado) return;
    const t = el.getAttribute('title');
    if (!t || !t.trim()) return;
    esconder();
    alvo = el; el.dataset.dica = t; el.removeAttribute('title');
    if (matchMedia(TELA_PEQUENA).matches) return;   // em tela pequena, nenhuma dica (o title fica guardado: nem a do navegador)
    if ((ativo() || el.hasAttribute('data-dica-sempre')) && !el.matches(CAMPOS)) timer = setTimeout(() => mostrar(el), ATRASO);
}

const comTitulo = (e) => e.target.closest && e.target.closest('[title], [data-dica]');

/** Mouse sobre o elemento (o toque e a caneta não contam) */
function passar(e) {
    if (e.pointerType !== 'mouse') return;
    const el = comTitulo(e);
    if (clicado && el !== clicado) clicado = null;
    entrar(el);
}

/** Foco pelo teclado (o foco de um clique ou de um toque não mostra a dica) */
function focar(e) {
    const el = comTitulo(e);
    if (el && e.target.matches(':focus-visible')) entrar(el);
}

function sair(e) {
    if (!alvo) return;
    if (e.relatedTarget && alvo.contains(e.relatedTarget)) return;
    if (clicado === alvo) clicado = null;
    esconder();
}

/** Clique ou toque: esconde, e o elemento só volta a mostrar a dica depois de o mouse sair dele */
function apertar(e) {
    clicado = comTitulo(e) || null;
    if (clicado && clicado === alvo) {   // o title continua guardado até sair: nem a dica do navegador aparece
        clearTimeout(timer); timer = null;
        if (dica) dica.hidden = true;
        return;
    }
    esconder();
}

export function iniciarTooltip(opcoes = {}) {
    if (opcoes.ativo) ativo = opcoes.ativo;
    document.addEventListener('pointerover', passar, true);
    document.addEventListener('focusin', focar, true);
    document.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse') sair(e); }, true);
    document.addEventListener('focusout', sair, true);
    document.addEventListener('pointerdown', apertar, true);
    ['keydown', 'scroll', 'wheel'].forEach(ev => document.addEventListener(ev, esconder, true));
    // ao imprimir, a dica do botão que chamou a impressão (ainda com foco) não fica na tela nem no papel
    addEventListener('beforeprint', esconder);
}

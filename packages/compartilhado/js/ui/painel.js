import { iconeEl } from '../../componentes/govbr-ds-mod/icone/icone.js';

/**
 * Barra lateral em tela pequena (abaixo de 992 px, o ponto de corte do GovBR-DS), comum aos dois aplicativos.
 * Cria no <main> o botão redondo que mostra e oculta a barra (sanduíche quando oculta, seta para a esquerda quando
 * aberta); Esc também a oculta. Na tela grande a barra é fixa e o botão não aparece (css/sidebar.css).
 * Mede ainda a altura do cabeçalho e do rodapé (--barra-topo e --barra-base, no <html>), que dão o espaço das
 * janelas em tela pequena (css/base.css).
 * Não recebe nada: usa o .sidebar, o <header> e o <footer> do app.html. Não devolve nada.
 */
const TELA_PEQUENA = '(max-width: 991.98px)';

export function iniciarPainel() {
    const painel = document.querySelector('.sidebar');
    if (!painel) return;
    if (!painel.id) painel.id = 'painel-lateral';

    const icone = iconeEl('bars');
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'painel-alternar';
    botao.setAttribute('aria-controls', painel.id);
    botao.append(icone);
    painel.before(botao);

    const aberto = () => painel.classList.contains('aberta');
    const definir = (abrir) => {
        painel.classList.toggle('aberta', abrir);
        const rotulo = abrir ? 'Ocultar painel' : 'Mostrar painel';
        botao.setAttribute('aria-expanded', String(abrir));
        botao.setAttribute('aria-label', rotulo);
        botao.title = rotulo;
        icone.className = 'icone icone-' + (abrir ? 'arrow-left' : 'bars');
    };
    definir(false);
    botao.addEventListener('click', () => definir(!aberto()));
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !aberto() || !matchMedia(TELA_PEQUENA).matches || document.querySelector('dialog[open]')) return;
        definir(false);
        botao.focus();
    });
    // ao passar de uma tela para a outra, a barra recomeça recolhida (na grande ela é fixa de qualquer jeito)
    matchMedia(TELA_PEQUENA).addEventListener('change', () => definir(false));

    const raiz = document.documentElement;
    const topo = document.querySelector('body > header'), base = document.querySelector('body > footer');
    const medir = () => {
        raiz.style.setProperty('--barra-topo', (topo ? topo.offsetHeight : 0) + 'px');
        raiz.style.setProperty('--barra-base', (base ? base.offsetHeight : 0) + 'px');
    };
    medir();
    const observador = new ResizeObserver(medir);
    [topo, base].forEach(el => { if (el) observador.observe(el); });
}

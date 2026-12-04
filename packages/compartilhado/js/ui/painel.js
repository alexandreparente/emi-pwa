import { criarAlternador, TELA_PEQUENA } from '../../componentes/painel-alternar.js';

/**
 * Barra lateral em tela pequena (abaixo de 992 px, o ponto de corte do GovBR-DS), comum aos dois aplicativos.
 * Põe no <main> o botão que mostra e oculta a barra (componentes/painel-alternar.js: sanduíche quando oculta, seta
 * para a esquerda quando aberta); Esc também a oculta. Na tela grande a barra é fixa e o botão não aparece (css/sidebar.css).
 * Mede ainda a altura do cabeçalho e do rodapé (--barra-topo e --barra-base, no <html>), que dão o espaço das
 * janelas em tela pequena (css/base.css).
 * Não recebe nada: usa o .sidebar, o <header> e o <footer> do app.html. Devolve o alternador da barra
 * ({ botao, definir(abrir), aberto() }, para o app pôr outros botões junto), ou null sem .sidebar.
 */
export function iniciarPainel() {
    const painel = document.querySelector('.sidebar');
    if (!painel) return null;
    if (!painel.id) painel.id = 'painel-lateral';
    const alt = criarAlternador({ painel, icones: ['bars', 'arrow-left'] });
    painel.before(alt.botao);

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !alt.aberto() || !matchMedia(TELA_PEQUENA).matches || document.querySelector('dialog[open]')) return;
        alt.definir(false);
        alt.botao.focus();
    });
    // ao passar de uma tela para a outra, a barra recomeça recolhida (na grande ela é fixa de qualquer jeito)
    matchMedia(TELA_PEQUENA).addEventListener('change', () => alt.definir(false));

    const raiz = document.documentElement;
    const topo = document.querySelector('body > header'), base = document.querySelector('body > footer');
    const medir = () => {
        raiz.style.setProperty('--barra-topo', (topo ? topo.offsetHeight : 0) + 'px');
        raiz.style.setProperty('--barra-base', (base ? base.offsetHeight : 0) + 'px');
    };
    medir();
    const observador = new ResizeObserver(medir);
    [topo, base].forEach(el => { if (el) observador.observe(el); });
    return alt;
}

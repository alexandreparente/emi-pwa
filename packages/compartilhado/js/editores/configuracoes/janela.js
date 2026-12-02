/**
 * Janela de Configurações (<dialog>): abrir, fechar e navegar pelas abas. Não sabe o que há dentro das abas.
 * A faixa das abas tem uma linha só e rola na horizontal, como a Tab do GovBR-DS: com toque (swipe nativo) ou arrastando
 * com o mouse, nos dois sentidos; o lado com abas ocultas é marcado (tem-esquerda, tem-direita) e a aba mostrada fica à vista.
 *
 *   const janela = iniciarJanela({
 *     dialogo: 'settings-dialog', abrir: 'settings-btn', fechar: 'settings-close',
 *     abas: ['themes', 'logos', ...],      // na ordem; ids: settings-tab-<aba> (botão) e settings-panel-<aba> (painel)
 *     abaInicial: 'themes',                // a que abre pelo botão
 *     aoAbrir: () => {},                   // antes de mostrar (ex.: cancelar edições e redesenhar as listas)
 *     aoFechar: () => {},
 *   })
 *   janela.abrir('logos'), janela.mostrar('logos')
 */
import { byId, fecharPeloFundo } from '../../../componentes/dom.js';

export function iniciarJanela({ dialogo, abrir, fechar, abas, abaInicial = abas[0], aoAbrir = () => {}, aoFechar = () => {}, prefixoAba = 'settings-tab-', prefixoPainel = 'settings-panel-' }) {
    const dlg = byId(dialogo);
    const faixa = byId(prefixoAba + abas[0]).parentElement;

    /** Marca os lados da faixa que têm abas ocultas (o CSS esmaece esse lado) */
    function marcarLados() {
        const max = faixa.scrollWidth - faixa.clientWidth;
        faixa.classList.toggle('tem-esquerda', faixa.scrollLeft > 1);
        faixa.classList.toggle('tem-direita', faixa.scrollLeft < max - 1);
    }

    /** Rola a faixa só o necessário para a aba ficar inteira à vista */
    function revelar(aba) {
        const f = faixa.getBoundingClientRect(), a = aba.getBoundingClientRect();
        if (a.left < f.left) faixa.scrollLeft -= f.left - a.left;
        else if (a.right > f.right) faixa.scrollLeft += a.right - f.right;
        marcarLados();
    }

    // arrastar com o mouse (o toque já rola a faixa sozinho); um arrasto não conta como clique na aba
    let inicio = null, arrastou = false;
    faixa.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        inicio = { x: e.clientX, rolagem: faixa.scrollLeft }; arrastou = false;
    });
    faixa.addEventListener('pointermove', (e) => {
        if (!inicio) return;
        const dx = e.clientX - inicio.x;
        if (!arrastou && Math.abs(dx) < 5) return;
        if (!arrastou) { arrastou = true; try { faixa.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ } faixa.classList.add('arrastando'); }
        faixa.scrollLeft = inicio.rolagem - dx;
    });
    const soltar = () => { inicio = null; faixa.classList.remove('arrastando'); };
    faixa.addEventListener('pointerup', soltar);
    faixa.addEventListener('pointercancel', soltar);
    faixa.addEventListener('click', (e) => { if (arrastou) { e.stopPropagation(); e.preventDefault(); arrastou = false; } }, true);
    faixa.addEventListener('scroll', marcarLados, { passive: true });
    window.addEventListener('resize', () => { if (dlg.open) marcarLados(); });

    /** Mostra uma aba e esconde as outras */
    function mostrar(nome) {
        abas.forEach(a => {
            const ligada = a === nome, aba = byId(prefixoAba + a);
            aba.setAttribute('aria-selected', String(ligada));
            aba.classList.toggle('is-active', ligada);
            aba.tabIndex = ligada ? 0 : -1;
            byId(prefixoPainel + a).hidden = !ligada;
        });
        if (dlg.open) revelar(byId(prefixoAba + nome));
    }

    function abrirEm(aba = abaInicial) {
        aoAbrir();
        if (!dlg.open) dlg.showModal();
        mostrar(aba);   // com a janela aberta, para a faixa ter tamanho e a aba ir para a vista
    }

    byId(abrir).addEventListener('click', () => abrirEm(abaInicial));
    byId(fechar).addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', aoFechar);
    fecharPeloFundo(dlg);
    abas.forEach(a => byId(prefixoAba + a).addEventListener('click', () => mostrar(a)));

    return { abrir: abrirEm, mostrar };
}

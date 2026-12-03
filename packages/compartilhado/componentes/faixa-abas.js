/**
 * Faixa de abas que rola na horizontal, como a Tab do GovBR-DS em tela pequena: com toque (swipe nativo) ou arrastando
 * com o mouse, nos dois sentidos. O lado com abas ocultas ganha a classe tem-esquerda ou tem-direita (o CSS esmaece esse
 * lado: .settings-tabs, em css/settings.css). Um arrasto não conta como clique na aba.
 * Usada pela janela de Configurações (editores/configuracoes/janela.js) e pelo editor de temas.
 *
 * @param {HTMLElement} faixa o elemento com as abas (role="tablist")
 * @returns {{revelar:(aba:HTMLElement) => void, marcarLados:() => void}} rolar a faixa até uma aba ficar inteira à
 *   vista e remarcar os lados (chame depois de mostrar a faixa, que oculta não tem tamanho)
 */
export function faixaRolavel(faixa) {
    function marcarLados() {
        const max = faixa.scrollWidth - faixa.clientWidth;
        faixa.classList.toggle('tem-esquerda', faixa.scrollLeft > 1);
        faixa.classList.toggle('tem-direita', faixa.scrollLeft < max - 1);
    }

    function revelar(aba) {
        const f = faixa.getBoundingClientRect(), a = aba.getBoundingClientRect();
        if (a.left < f.left) faixa.scrollLeft -= f.left - a.left;
        else if (a.right > f.right) faixa.scrollLeft += a.right - f.right;
        marcarLados();
    }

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
    window.addEventListener('resize', () => { if (faixa.offsetParent) marcarLados(); });

    return { revelar, marcarLados };
}

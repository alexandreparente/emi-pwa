import { iconeHtml } from '../icone/icone.js';

/**
 * Carrossel do GovBR-DS (br-carousel, com o indicador de páginas br-step), comportamento do BRCarousel de
 * vendor/govbr-ds/core.min.js e CSS de vendor/govbr-ds/components/carousel.min.css e step.min.css.
 *
 *   const c = montarCarrossel(caixa, { rotulo: 'Miniaturas', paginas: [el1, el2, ...], aoMudar: (n) => {} });
 *   c.irPara(n); c.atual();
 *
 * Recebe a caixa (o conteúdo dela é trocado pelo carrossel), o nome acessível, as páginas (elementos ou HTML) e
 * `aoMudar(n)`, chamada quando a página ativa muda (setas, indicador ou gesto). Devolve { el, irPara, atual }.
 * As setas usam os ícones do app (icone.js) no lugar dos do Font Awesome em fonte.
 */
export function montarCarrossel(caixa, { rotulo, paginas, inicial = 0, aoMudar = () => {} }) {
    const n = Math.max(1, paginas.length), ini = Math.min(Math.max(0, inicial), n - 1);
    const el = document.createElement('div');
    el.className = 'br-carousel carrossel';
    el.setAttribute('aria-label', rotulo); el.setAttribute('aria-roledescription', 'carousel'); el.setAttribute('data-mobile-nav', '');
    const seta = (lado, nome) => `<div class="carousel-button"><button class="br-button carousel-btn-${lado} terciary circle" type="button" aria-label="${nome}">${iconeHtml(lado === 'prev' ? 'chevron-left' : 'chevron-right')}</button></div>`;
    el.innerHTML = seta('prev', 'Anterior') + '<div class="carousel-stage"></div>' + seta('next', 'Próximo')
        + `<div class="carousel-step"><nav class="br-step" data-initial="${ini + 1}" data-type="simple" role="none"><div class="step-progress" role="listbox" aria-orientation="horizontal" aria-label="Páginas de ${rotulo}">`
        + Array.from({ length: n }, (_, i) => `<button class="step-progress-btn" role="option" aria-posinset="${i + 1}" aria-setsize="${n}" type="button"><span class="step-info">Página ${i + 1} de ${n}</span></button>`).join('')
        + '</div></nav></div>';
    const palco = el.querySelector('.carousel-stage');
    (paginas.length ? paginas : ['']).forEach((p, i) => {
        const pg = document.createElement('div');
        pg.className = 'carousel-page'; pg.setAttribute('role', 'group'); pg.setAttribute('aria-roledescription', 'slide');
        pg.setAttribute('aria-label', `Página ${i + 1} de ${n}`);
        if (i === ini) pg.setAttribute('active', '');
        if (typeof p === 'string') pg.innerHTML = p; else pg.append(p);
        palco.append(pg);
    });
    caixa.replaceChildren(el);
    const BRCarousel = globalThis.core && globalThis.core.BRCarousel;
    const inst = BRCarousel ? new BRCarousel('br-carousel', el) : null;
    let atual = ini;
    const irPara = (k) => {
        k = Math.min(Math.max(0, k), n - 1);
        if (inst) { inst.setActiveStep(k); inst.setActiveStage(k); }
        else { palco.querySelectorAll('.carousel-page').forEach((pg, i) => pg.toggleAttribute('active', i === k)); avisar(); }
    };
    // a página ativa é a que tem o atributo "active": qualquer caminho (seta, indicador, gesto) passa por ele
    const avisar = () => {
        const k = [...palco.children].findIndex(pg => pg.hasAttribute('active'));
        if (k >= 0 && k !== atual) { atual = k; aoMudar(k); }
    };
    new MutationObserver(avisar).observe(palco, { subtree: true, attributes: true, attributeFilter: ['active'] });
    return { el, irPara, atual: () => atual };
}

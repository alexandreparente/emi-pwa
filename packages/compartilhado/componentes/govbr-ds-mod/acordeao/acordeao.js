import { iconeHtml } from '../icone/icone.js';

/**
 * Seções recolhíveis no visual do Accordion do GovBR-DS (br-accordion; CSS de vendor/govbr-ds/components/accordion.min.css).
 * O comportamento é próprio (não o BRAccordion do core.min.js, que troca ícones do Font Awesome em fonte): o clique no
 * cabeçalho abre ou fecha a seção (atributo `active` no .item, `aria-expanded` no botão). Por padrão várias podem ficar
 * abertas; com `{ exclusivo: true }` em `ligarAcordeao`, abrir uma fecha a que estava aberta (uma por vez; todas podem
 * ficar fechadas).
 *
 *   caixa.innerHTML = acordeaoHtml([{ id: 'rec', titulo: 'Recursos (3)', conteudo: '<p>…</p>', aberta: true }, …]);
 *   ligarAcordeao(caixa, (id, aberta) => { … });
 *
 * `acordeaoHtml` recebe as seções (id único na página, título em HTML, conteúdo em HTML, aberta) e devolve o HTML;
 * `ligarAcordeao` liga os cabeçalhos dentro de `raiz` e avisa `aoMudar(id, aberta)` (no modo exclusivo, primeiro de
 * cada seção que se fechou e depois da que se abriu).
 */
export function acordeaoHtml(secoes) {
    return `<div class="br-accordion acordeao">${secoes.map(s => `<div class="item"${s.aberta ? ' active' : ''}>
<button class="header" type="button" aria-controls="${s.id}" aria-expanded="${s.aberta ? 'true' : 'false'}"><span class="icon">${iconeHtml(s.aberta ? 'chevron-up' : 'chevron-down')}</span><span class="title">${s.titulo}</span></button>
</div><div class="content" id="${s.id}">${s.conteudo}</div>`).join('')}</div>`;
}

export function ligarAcordeao(raiz, aoMudar = () => {}, { exclusivo = false } = {}) {
    const definir = (b, aberta) => {
        b.parentElement.toggleAttribute('active', aberta);
        b.setAttribute('aria-expanded', String(aberta));
        b.querySelector('.icon').innerHTML = iconeHtml(aberta ? 'chevron-up' : 'chevron-down');
        aoMudar(b.getAttribute('aria-controls'), aberta);
    };
    raiz.querySelectorAll('.br-accordion.acordeao > .item > .header').forEach(b => b.addEventListener('click', () => {
        const aberta = !b.parentElement.hasAttribute('active');
        if (exclusivo && aberta) {
            b.closest('.br-accordion').querySelectorAll(':scope > .item[active] > .header').forEach(o => { if (o !== b) definir(o, false); });
        }
        definir(b, aberta);
    }));
}

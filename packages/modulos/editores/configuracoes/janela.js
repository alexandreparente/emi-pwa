/**
 * Janela de Configurações (<dialog>): abrir, fechar e navegar pelas abas. Não sabe o que há dentro das abas.
 * A faixa das abas tem uma linha só e rola na horizontal, como a Tab do GovBR-DS: com toque (swipe nativo) ou arrastando
 * com o mouse, nos dois sentidos (componentes/faixa-abas.js); o lado com abas ocultas é esmaecido e a aba mostrada fica à vista.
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
import { byId, fecharPeloFundo } from '#interface/componentes/dom.js';
import { faixaRolavel } from '#interface/componentes/faixa-abas.js';

export function iniciarJanela({ dialogo, abrir, fechar, abas, abaInicial = abas[0], aoAbrir = () => {}, aoFechar = () => {}, prefixoAba = 'settings-tab-', prefixoPainel = 'settings-panel-' }) {
    const dlg = byId(dialogo);
    const faixa = byId(prefixoAba + abas[0]).parentElement;

    const { revelar } = faixaRolavel(faixa);   // rolagem com toque e arrasto (componentes/faixa-abas.js)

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

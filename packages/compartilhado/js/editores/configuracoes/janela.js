/**
 * Janela de Configurações (<dialog>): abrir, fechar e navegar pelas abas. Não sabe o que há dentro das abas.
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

    /** Mostra uma aba e esconde as outras */
    function mostrar(nome) {
        abas.forEach(a => {
            const ligada = a === nome, aba = byId(prefixoAba + a);
            aba.setAttribute('aria-selected', String(ligada));
            aba.classList.toggle('is-active', ligada);
            aba.tabIndex = ligada ? 0 : -1;
            byId(prefixoPainel + a).hidden = !ligada;
        });
    }

    function abrirEm(aba = abaInicial) {
        aoAbrir();
        mostrar(aba);
        if (!dlg.open) dlg.showModal();
    }

    byId(abrir).addEventListener('click', () => abrirEm(abaInicial));
    byId(fechar).addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', aoFechar);
    fecharPeloFundo(dlg);
    abas.forEach(a => byId(prefixoAba + a).addEventListener('click', () => mostrar(a)));

    return { abrir: abrirEm, mostrar };
}

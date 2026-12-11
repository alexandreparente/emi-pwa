import { byId } from '#interface/componentes/dom.js';
import { bus, definirFerramenta, state } from '../nucleo/aplicativo-estado.js';

/**
 * Caixa de ferramentas (coluna à direita): destaca a ferramenta ativa (aria-pressed e .ativa) e troca a ferramenta pelos
 * botões com data-ferramenta. Pan (mover o mapa) e Selecionar valem sempre e um exclui o outro (como todas as ferramentas);
 * as de desenho só com camada em edição (edicao/ as deixa inativas). O que cada ferramenta faz fica nas seções (camadas/,
 * edicao/, gps/), que escutam 'ferramenta'.
 * Atalhos: Esc volta a Selecionar; Ctrl+Z e Ctrl+Y vão aos botões Desfazer e Refazer.
 * Recebe: nada. Devolve: nada.
 */
export function iniciarFerramentas() {
    const botoes = [...document.querySelectorAll('.caixa-ferramentas [data-ferramenta]')];
    const marcar = (nome) => botoes.forEach(b => {
        const ativo = b.dataset.ferramenta === nome;
        b.classList.toggle('ativa', ativo);
        b.setAttribute('aria-pressed', String(ativo));
    });
    botoes.forEach(b => b.addEventListener('click', () => definirFerramenta(b.dataset.ferramenta)));
    bus.on('ferramenta', marcar);
    marcar(state.ferramenta);

    document.addEventListener('keydown', (e) => {
        if (document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (e.key === 'Escape' && state.editando && state.ferramenta !== 'selecionar') definirFerramenta('selecionar');
        const ctrl = e.ctrlKey || e.metaKey;
        if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); byId('ferr-desfazer').click(); }
        if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); byId('ferr-refazer').click(); }
    });
}

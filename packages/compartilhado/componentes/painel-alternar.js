import { iconeEl } from './govbr-ds-mod/icone/icone.js';

/** Tela pequena: abaixo de 992 px, o ponto de corte do GovBR-DS (o mesmo dos @media do CSS) */
export const TELA_PEQUENA = '(max-width: 991.98px)';

/**
 * Botão que mostra e oculta um painel lateral em tela pequena (abaixo de 992 px): quadrado no desenho dos botões da
 * barra de zoom e da caixa de ferramentas do editor de modelos (classes .painel-alternar, css/sidebar.css, e .botao-flutuante, css/viewer.css). O painel aberto ganha a classe
 * "aberta"; o CSS de quem usa decide como ele aparece (por cima do conteúdo, oculto com visibility, fora do Tab).
 * Usado pela barra lateral do app (ui/painel.js) e pelas duas barras do editor de modelos.
 *
 * @param {object} o
 * @param {HTMLElement} o.painel o painel controlado (recebe um id, se não tiver)
 * @param {[string, string]} o.icones ícone com o painel oculto e com ele aberto (ex.: ['bars', 'arrow-left'])
 * @param {[string, string]} [o.rotulos] nome do botão com o painel oculto e aberto (aria-label e title)
 * @param {string} [o.classe] classe extra do botão (posição)
 * @param {(aberto:boolean) => void} [o.aoMudar] avisado depois de cada troca
 * @returns {{botao:HTMLButtonElement, definir:(abrir:boolean) => void, aberto:() => boolean}}
 *   o botão (quem usa o põe na página), a troca e o estado; o clique no botão alterna
 */
export function criarAlternador({ painel, icones, rotulos = ['Mostrar painel', 'Ocultar painel'], classe = '', aoMudar = () => {} }) {
    if (!painel.id) painel.id = 'painel-' + Math.random().toString(36).slice(2, 8);
    const icone = iconeEl(icones[0]);
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = ('painel-alternar botao-flutuante ' + classe).trim();
    botao.setAttribute('aria-controls', painel.id);
    botao.append(icone);

    const aberto = () => painel.classList.contains('aberta');
    const definir = (abrir) => {
        painel.classList.toggle('aberta', abrir);
        const rotulo = rotulos[abrir ? 1 : 0];
        botao.setAttribute('aria-expanded', String(abrir));
        botao.setAttribute('aria-label', rotulo);
        botao.title = rotulo;
        icone.className = 'icone icone-' + icones[abrir ? 1 : 0];
        aoMudar(abrir);
    };
    definir(false);
    botao.addEventListener('click', () => definir(!aberto()));
    return { botao, definir, aberto };
}

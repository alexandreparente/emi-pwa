import { iconeEl } from './govbr-ds-mod/icone/icone.js';

/** Tela pequena: abaixo de 992 px, o ponto de corte do GovBR-DS (o mesmo dos @media do CSS) */
export const TELA_PEQUENA = '(max-width: 991.98px)';

/**
 * Botão que mostra e oculta um painel lateral em tela pequena (abaixo de 992 px): quadrado no desenho dos botões da
 * barra de zoom e da caixa de ferramentas do editor de modelos (classes .painel-alternar, css/sidebar.css, e .botao-flutuante, css/viewer.css). O painel aberto ganha a classe
 * "aberta"; o CSS de quem usa decide como ele aparece (por cima do conteúdo, oculto com visibility, fora do Tab).
 * Usado pela barra lateral do app (ui/painel.js), com o botão já escrito no app.html (aparece no primeiro desenho, antes
 * do JS), e pelas duas barras do editor de modelos, que criam o botão aqui.
 *
 * @param {object} o
 * @param {HTMLElement} o.painel o painel controlado (recebe um id, se não tiver)
 * @param {[string, string]} o.icones ícone com o painel oculto e com ele aberto (ex.: ['bars', 'arrow-left'])
 * @param {HTMLButtonElement} [o.botao] botão já existente na página: o ícone que ele tem (ex.: SVG inline) fica como o do
 *   painel oculto; sem ele, o botão é criado com o ícone icones[0]
 * @param {[string, string]} [o.rotulos] nome do botão com o painel oculto e aberto (aria-label e title)
 * @param {string} [o.classe] classe extra do botão (posição); só quando o botão é criado aqui
 * @param {(aberto:boolean) => void} [o.aoMudar] avisado depois de cada troca
 * @returns {{botao:HTMLButtonElement, definir:(abrir:boolean) => void, aberto:() => boolean}}
 *   o botão (quem o criou aqui o põe na página), a troca e o estado; o clique no botão alterna
 */
export function criarAlternador({ painel, icones, botao = null, rotulos = ['Mostrar painel', 'Ocultar painel'], classe = '', aoMudar = () => {} }) {
    if (!painel.id) painel.id = 'painel-' + Math.random().toString(36).slice(2, 8);
    if (!botao) {
        botao = document.createElement('button');
        botao.type = 'button';
        botao.className = ('painel-alternar botao-flutuante ' + classe).trim();
        botao.append(iconeEl(icones[0]));
    }
    botao.setAttribute('aria-controls', painel.id);
    const iconeDe = [botao.querySelector('.icone') || botao.appendChild(iconeEl(icones[0])), iconeEl(icones[1])];

    const aberto = () => painel.classList.contains('aberta');
    const definir = (abrir) => {
        painel.classList.toggle('aberta', abrir);
        const rotulo = rotulos[abrir ? 1 : 0];
        botao.setAttribute('aria-expanded', String(abrir));
        botao.setAttribute('aria-label', rotulo);
        botao.title = rotulo;
        const atual = iconeDe[abrir ? 0 : 1];
        if (atual.isConnected) atual.replaceWith(iconeDe[abrir ? 1 : 0]);
        aoMudar(abrir);
    };
    definir(false);
    botao.addEventListener('click', () => definir(!aberto()));
    return { botao, definir, aberto };
}

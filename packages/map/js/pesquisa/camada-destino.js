import { byId, criar } from '#interface/componentes/dom.js';
import { iconeEl } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { camadasQueRecebem } from '../nucleo/camadas-regras.js';
import { bus, state } from '../nucleo/aplicativo-estado.js';
import { marcaCamada } from '../ui/marca-camada.js';

/**
 * Botão Criar camada da pesquisa (rota e Lat, lon), com a escolha da camada:
 *  - sem camada criada pelo aplicativo para isso: só "Criar camada";
 *  - com alguma: "Adicionar a nome" (a que recebeu por último) e a seta ▾, que abre o menu com essas camadas e Nova camada. Escolher
 *    no menu só muda o destino e o texto do botão (com Nova camada, "Criar camada"); quem grava é o botão. As camadas do usuário não aparecem (nucleo/camadas-regras.js: camadasQueRecebem).
 * A lista abre encostada no botão, com a largura dele (padrão Dropdown do GovBR-DS). Setas sobem e descem no menu; Esc e o toque fora fecham.
 * Recebe: o id do botão (a seta é <id>-abrir e o menu, <id>-menu), o que a camada recebe ('Rotas' ou 'Coordenadas') e
 * aoGravar(para), com o id da camada ou 'nova'. Escuta: 'camadas', 'edicao'.
 * Depois de gravar, o botão some, para não repetir o item sem querer. Devolve: { mostrar() }, para o próximo item.
 */
export function criarCamadaDestino(id, recebe, aoGravar) {
    const botao = byId(id), seta = byId(id + '-abrir'), menu = byId(id + '-menu'), dica = botao.title;
    let escolhida = null;   // id da camada ou 'nova', até gravar; null: a que recebeu por último
    const camadas = () => camadasQueRecebem(state.camadas, recebe, state.editando);

    /** Destino do botão: a camada, ou null para uma nova */
    const destino = () => (escolhida === 'nova' ? null : camadas().find(c => c.id === escolhida) || camadas()[0] || null);

    function fechar() {
        menu.hidden = true;
        seta.setAttribute('aria-expanded', 'false');
    }

    function atualizar() {
        const atual = destino();
        fechar();
        seta.hidden = !camadas().length;
        botao.textContent = atual ? `Adicionar a ${atual.nome}` : 'Criar camada';
        botao.title = atual ? botao.textContent : dica;
    }

    function item(marca, nome, para, marcado) {
        const b = criar('button', 'pesquisa-menu-item');
        b.type = 'button';
        b.title = nome;
        b.setAttribute('role', 'menuitemradio');
        b.setAttribute('aria-checked', String(marcado));
        b.append(marca, criar('span', '', nome));
        b.addEventListener('click', () => { escolhida = para; atualizar(); botao.focus(); });
        return b;
    }

    function abrir() {
        const atual = destino();
        menu.replaceChildren(...camadas().map(c => item(marcaCamada(c.cor), c.nome, c.id, c === atual)), item(iconeEl('plus'), 'Nova camada', 'nova', !atual));
        menu.hidden = false;
        seta.setAttribute('aria-expanded', 'true');
        (menu.querySelector('[aria-checked="true"]') || menu.firstElementChild).focus();
    }

    botao.addEventListener('click', () => {
        const para = destino()?.id || 'nova';
        escolhida = null;   // a que recebe agora passa a ser a do botão
        botao.parentElement.hidden = true;
        byId('pesquisa-modo').focus();
        aoGravar(para);
    });
    seta.addEventListener('click', () => (menu.hidden ? abrir() : fechar()));
    menu.addEventListener('keydown', (e) => {
        const itens = [...menu.children], i = itens.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); itens[(i + (e.key === 'ArrowDown' ? 1 : -1) + itens.length) % itens.length].focus(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); seta.focus(); }
    });
    document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target) && !seta.contains(e.target)) fechar(); }, true);
    menu.addEventListener('focusout', (e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget) && e.relatedTarget !== seta) fechar(); });
    ['camadas', 'edicao'].forEach(ev => bus.on(ev, atualizar));
    atualizar();
    return { mostrar() { botao.parentElement.hidden = false; } };
}

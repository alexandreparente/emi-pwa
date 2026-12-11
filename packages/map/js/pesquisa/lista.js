import { criar } from '#interface/componentes/dom.js';
import { iconeEl } from '#interface/componentes/govbr-ds-mod/icone/icone.js';

/**
 * Lista abaixo da barra de pesquisa (#pesquisa-resultados), comum aos dois modos: os resultados de Buscar na camada e as
 * sugestões da Origem e do Destino da rota. Cada item tem nome, detalhe (opcional) e ícone (opcional); o item inativo
 * aparece em cinza e não se escolhe. Setas sobem e descem o foco; quem chama decide o que Enter faz (escolhido()).
 *   const lista = criarLista(elemento, aoEscolher)
 *   lista.mostrar(campo, itens, resumo?)  itens: [{ nome, detalhe?, icone?, inativo?, ... }] (o item volta inteiro a aoEscolher)
 *   lista.esconder();  lista.visivel();  lista.dono() → o campo da lista mostrada;  lista.mover(+1 | -1);  lista.escolhido()
 */
export function criarLista(el, aoEscolher) {
    let itens = [], foco = -1, campo = null;

    function esconder() {
        el.hidden = true;
        el.replaceChildren();
        itens = []; foco = -1;
        if (campo) { campo.setAttribute('aria-expanded', 'false'); campo.removeAttribute('aria-activedescendant'); }
        campo = null;
    }

    function mostrar(dono, novos, resumo) {
        if (campo && campo !== dono) campo.setAttribute('aria-expanded', 'false');
        campo = dono;
        itens = novos; foco = -1;
        const botoes = itens.map((it, k) => {
            const b = criar('button', 'pesquisa-item' + (it.icone ? ' com-icone' : '') + (it.inativo ? ' inativo' : ''));
            b.type = 'button';
            b.id = 'pesquisa-item-' + k;
            b.setAttribute('role', 'option');
            if (it.icone) b.append(iconeEl(it.icone));
            const textos = criar('span', 'pesquisa-item-textos');
            textos.append(criar('span', 'pesquisa-item-nome', it.nome));
            if (it.detalhe) textos.append(criar('span', 'pesquisa-item-valor', it.detalhe));
            b.append(textos);
            b.addEventListener('mousedown', (e) => e.preventDefault());   // o campo não perde o foco
            b.addEventListener('click', () => aoEscolher(it));
            return b;
        });
        el.replaceChildren(...(resumo ? [criar('p', 'pesquisa-resumo', resumo)] : []), ...botoes);
        el.hidden = !botoes.length && !resumo;
        campo.setAttribute('aria-expanded', String(!el.hidden));
    }

    function mover(passo) {
        const botoes = el.querySelectorAll('.pesquisa-item');
        if (!botoes.length) return;
        foco = (foco + passo + botoes.length) % botoes.length;
        botoes.forEach((b, i) => b.classList.toggle('foco', i === foco));
        botoes[foco].scrollIntoView({ block: 'nearest' });
        if (campo) campo.setAttribute('aria-activedescendant', botoes[foco].id);
    }

    return {
        mostrar, esconder, mover,
        visivel: () => !el.hidden,
        dono: () => campo,
        itens: () => itens,
        escolhido: () => (foco >= 0 ? itens[foco] : null),
    };
}

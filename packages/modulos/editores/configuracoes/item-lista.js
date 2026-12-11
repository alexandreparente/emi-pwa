import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { umaLinha } from './apoio.js';

/**
 * Listas da janela de Configurações (mesmo estilo das listas da barra lateral): o item de lista e o preenchimento
 * da lista com o contador do cabeçalho. Não sabe de onde vêm os itens: quem chama entrega as opções de cada um.
 */

const criar = (tag, classe, texto) => {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto != null) el.textContent = texto;
    return el;
};
const ativarComTeclado = (fn) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); fn(); } };

/**
 * Item da lista: nome e, no fim, × (item do usuário) ou cadeado (`aoRemover` ausente: item que já vem com o aplicativo).
 *   texto, dica            nome mostrado e texto ao passar o mouse (por padrão, o próprio nome)
 *   aoRemover, tituloRemover
 *   selecao                { selecionado, aoSelecionar? }: destaca o item; com `aoSelecionar`, o clique (ou Enter) o aciona
 *   icone                  HTML de um ícone depois do nome
 *   aoEditar               mostra o lápis, que abre o editor do item
 *   estrela                { ligado, alternar }: marca o item como padrão (já vem selecionado ao abrir o aplicativo)
 *   editado                { desatualizado, aoRestaurar }: item do aplicativo substituído pela versão do usuário: a marca
 *                          "editado" depois do nome ("original atualizado" se o original mudou desde a edição) e, no lugar
 *                          do cadeado, a seta de restaurar
 *   oculto                 { ligado, alternar }: olho (item do aplicativo): oculto, ele sai das listas do aplicativo e a linha fica em cinza
 *   mover                  { subir, descer }: setas de ordem; cada uma é a função ou null (no topo ou no fim da lista)
 *   enquadrar              { titulo, fn }: botão de enquadrar (o mesmo ícone do card Camadas), por exemplo a área do item no mapa
 */

/** Botão pequeno da linha (ícone): `fn` null o deixa desabilitado */
function botaoLinha(icone, titulo, aria, fn, classe) {
    const b = criar('span', 'queue-item-move ' + classe);
    b.innerHTML = iconeHtml(icone);
    b.title = titulo;
    b.setAttribute('role', 'button');
    b.setAttribute('aria-label', aria);
    if (fn) {
        b.tabIndex = 0;
        b.onclick = (e) => { e.stopPropagation(); fn(); };
        b.onkeydown = ativarComTeclado(fn);
    } else {
        b.classList.add('is-desabilitado');
        b.setAttribute('aria-disabled', 'true');
        b.onclick = (e) => e.stopPropagation();
    }
    return b;
}

export function itemLista({ texto, dica, aoRemover, tituloRemover, selecao, icone, aoEditar, estrela, editado, oculto, mover, enquadrar }) {
    const nome = umaLinha(texto);
    const item = criar('div', 'br-item queue-item');
    const rotulo = criar('span', 'queue-item-name', nome);
    rotulo.title = dica || nome;
    const remover = criar('span', 'queue-item-remove');
    if (aoRemover) {
        remover.innerHTML = iconeHtml('trash-can');
        remover.title = tituloRemover;
        remover.onclick = (e) => { e.stopPropagation(); aoRemover(); };
    } else if (editado) {
        item.classList.add('is-fixed', 'is-editado');
        remover.innerHTML = iconeHtml('rotate-left');
        remover.title = 'Restaurar o padrão do aplicativo (apaga a sua versão)';
        remover.tabIndex = 0;
        remover.setAttribute('role', 'button');
        remover.setAttribute('aria-label', 'Restaurar o padrão do aplicativo: ' + nome);
        remover.onclick = (e) => { e.stopPropagation(); editado.aoRestaurar(); };
        remover.onkeydown = ativarComTeclado(editado.aoRestaurar);
        rotulo.title = (dica || nome) + '\nSua versão do item do aplicativo; o original está guardado.';
    } else {
        item.classList.add('is-fixed');
        remover.innerHTML = iconeHtml('lock');
        remover.title = 'Já vem com o aplicativo: não pode ser removido';
    }
    if (selecao) {
        item.classList.toggle('active', !!selecao.selecionado);
        if (selecao.aoSelecionar) {
            item.tabIndex = 0;
            item.setAttribute('role', 'button');
            item.setAttribute('aria-pressed', String(!!selecao.selecionado));
            item.onclick = selecao.aoSelecionar;
            item.onkeydown = ativarComTeclado(selecao.aoSelecionar);
        }
    }
    let botaoEstrela = null;
    if (estrela) {
        const b = botaoEstrela = criar('button', 'camada-estrela' + (estrela.ligado ? ' is-ativa' : ''));
        b.type = 'button';
        b.innerHTML = iconeHtml('star');
        b.title = estrela.ligado ? 'Padrão: já vem selecionado ao abrir o aplicativo. Clique para desmarcar.' : 'Marcar como padrão: já vem selecionado ao abrir o aplicativo.';
        b.setAttribute('aria-pressed', String(estrela.ligado));
        b.setAttribute('aria-label', (estrela.ligado ? 'Desmarcar padrão: ' : 'Marcar como padrão: ') + nome);
        b.onclick = (e) => { e.stopPropagation(); estrela.alternar(); };
    }
    if (icone) { const w = criar('span', 'queue-item-icone'); w.innerHTML = icone; item.append(w); }
    // marca de texto depois do nome: "editado" ou, se o original mudou desde a edição, "original atualizado"
    const marca = editado ? criar('span', 'queue-item-editado' + (editado.desatualizado ? ' is-desatualizado' : ''), editado.desatualizado ? 'original atualizado' : 'editado') : null;
    if (marca) marca.title = editado.desatualizado ? 'Editado por você. O original do aplicativo mudou desde a sua edição: restaure para usar a versão nova.' : 'Editado por você (o original do aplicativo está guardado).';
    const olho = oculto ? botaoLinha(oculto.ligado ? 'eye-slash' : 'eye', oculto.ligado ? 'Oculto nas listas do aplicativo. Clique para mostrar.' : 'Ocultar nas listas do aplicativo',
        (oculto.ligado ? 'Mostrar ' : 'Ocultar ') + nome, oculto.alternar, 'queue-item-olho') : null;
    if (olho) { olho.setAttribute('aria-pressed', String(!oculto.ligado)); item.classList.toggle('is-oculto', !!oculto.ligado); }
    const ordem = mover ? [botaoLinha('chevron-up', 'Subir', 'Subir ' + nome, mover.subir, 'queue-item-ordem'), botaoLinha('chevron-down', 'Descer', 'Descer ' + nome, mover.descer, 'queue-item-ordem')] : [];
    const enq = enquadrar ? botaoLinha('expand', enquadrar.titulo, enquadrar.titulo + ': ' + nome, enquadrar.fn, 'queue-item-enquadrar') : null;
    const ed = aoEditar ? botaoLinha('edit', 'Editar', 'Editar ' + nome, aoEditar, 'queue-item-edit') : null;
    // comandos à direita, como no card Camadas: estrela, olho, subir, descer, enquadrar, editar e remover (ou cadeado)
    const comandos = criar('div', 'queue-item-actions queue-item-comandos');
    comandos.append(...[botaoEstrela, olho, ...ordem, enq, ed, remover].filter(Boolean));
    item.append(...[rotulo, marca, comandos].filter(Boolean));
    return item;
}

/**
 * Preenche uma lista e o contador do cabeçalho dela ("Rótulo (n)", com o total). Primeiro vêm os `fixos` (itens que
 * já vêm com o aplicativo, com cadeado) e depois os `itens` do usuário: cada um é um objeto de opções de `itemLista`.
 */
export function desenharLista({ lista, contador, rotulo, vazio, fixos = [], itens = [] }) {
    document.getElementById(contador).textContent = rotulo + ' (' + (fixos.length + itens.length) + ')';
    const linhas = [...fixos, ...itens].map(itemLista);
    document.getElementById(lista).replaceChildren(...(linhas.length ? linhas : [criar('div', 'queue-empty-msg', vazio)]));
}

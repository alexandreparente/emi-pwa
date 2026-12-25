import { criar } from '../../dom.js';
import { iconeHtml } from '../icone/icone.js';

/**
 * Lista de camadas dos cards de camadas dos três apps: em cada linha, o desenho da feição, o nome e o detalhe à esquerda e os comandos à
 * direita. Só aparência e interação: não sabe o que é uma camada; quem chama entrega os textos e o que cada botão faz. Fica num
 * contêiner `.queue-container.lista-camadas` > `.queue-header-bar` + `.queue-items.br-list` (lista-itens.css e lista-camadas.css).
 *
 *   linhaCamada({ id, simbolo, nome, detalhe, dica, classe, selecionada, oculta, botoes, aoSelecionar, aoAbrir }) → { item, detalhe }
 *     simbolo   HTML do desenho (nucleo/vector/estilo-camada.js simboloSvg) ou de um ícone
 *     dica      texto do detalhe ao passar o mouse (por padrão, o próprio detalhe)
 *     botoes    na ordem da tela; os vazios (null, false) são ignorados:
 *               { acao, icone, titulo, aria, fn, inativo, ligado, classe, id }   botão; `ligado` (true ou false) o faz de alternância
 *               { icone, titulo, classe, marca: true }                           só um sinal, sem ação (cadeado, estrela da principal)
 *     aoAbrir   duplo clique na linha
 *   mostrarCamadas(lista, linhas, vazio)   troca as linhas (ou põe o elemento `vazio`) e devolve o foco ao mesmo botão da mesma linha
 */
function botao({ acao = '', icone, titulo, aria = titulo, fn, inativo, ligado, classe, id, marca }) {
    const b = criar(marca ? 'span' : 'button', classe || (acao === 'remover' || acao === 'excluir' ? 'queue-item-remove' : 'queue-item-move'));
    b.innerHTML = iconeHtml(icone);
    b.title = titulo;
    b.setAttribute('aria-label', aria);
    if (id) b.id = id;
    if (marca) { b.setAttribute('role', 'img'); return b; }
    b.type = 'button';
    b.dataset.acao = acao;
    b.disabled = !!inativo;
    if (typeof ligado === 'boolean') b.setAttribute('aria-pressed', String(ligado));
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    return b;
}

export function linhaCamada({ id, simbolo, nome, detalhe, dica = detalhe, classe = '', selecionada, oculta, botoes, aoSelecionar, aoAbrir }) {
    const item = criar('div', `br-item queue-item camada-item ${classe}`.trim());
    item.dataset.camada = id;
    item.classList.toggle('active', !!selecionada);
    item.classList.toggle('camada-oculta', !!oculta);
    const desenho = criar('span', 'camada-simbolo');
    desenho.innerHTML = simbolo;
    const texto = criar('div', 'queue-item-name queue-item-linhas'), titulo = criar('span', 'camada-titulo', nome), linha2 = criar('span', 'queue-item-detalhe', detalhe);
    titulo.title = nome;
    linha2.title = dica;
    texto.append(titulo, linha2);
    const comandos = criar('div', 'queue-item-actions queue-item-comandos');
    comandos.append(...botoes.filter(Boolean).map(botao));
    item.append(desenho, texto, comandos);
    if (aoSelecionar) {
        item.tabIndex = 0;
        item.setAttribute('role', 'button');
        item.setAttribute('aria-pressed', String(!!selecionada));
        item.addEventListener('click', aoSelecionar);
        item.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === item) { e.preventDefault(); aoSelecionar(); } });
    }
    if (aoAbrir) item.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) aoAbrir(); });
    return { item, detalhe: linha2 };
}

export function mostrarCamadas(lista, linhas, vazio) {
    const ativo = lista.contains(document.activeElement) ? document.activeElement : null, dono = ativo && ativo.closest('.camada-item');
    lista.replaceChildren(...(linhas.length ? linhas : [vazio]));
    if (!dono) return;
    const item = [...lista.children].find(e => e.dataset.camada === dono.dataset.camada);
    if (!item) return;
    // a seta que chegou à ponta da lista fica inativa: o foco vai para a linha
    const b = ativo.dataset.acao && [...item.querySelectorAll('button')].find(x => x.dataset.acao === ativo.dataset.acao && !x.disabled);
    (b || item).focus({ preventScroll: true });
}

/**
 * Galeria genérica: um diálogo com miniaturas clicáveis, em grade de tamanho fixo (3 colunas e 2 linhas, 6 por página;
 * em tela pequena, abaixo de 992 px, 1 coluna e 2 linhas, 2 por página). Com mais itens que uma página, as páginas vão num carrossel do GovBR-DS; sem itens, mostra a mensagem `vazio`.
 *
 * Não conhece logotipos, setas nem o estado do aplicativo: recebe o que mostrar e o que fazer ao escolher.
 *
 *   iniciarGaleria({
 *     dialogo, grade, abrir, fechar,   // ids dos elementos do HTML (`grade`: a caixa onde entram a grade ou o carrossel)
 *     itens: () => [{ id, nome, src }],  // lido a cada abertura (catálogo oficial + itens do usuário)
 *     selecionado: (id) => boolean,    // destaca a miniatura da escolha atual (e abre o carrossel na página dela)
 *     escolher: async (id) => {},      // aplica a escolha; se lançar erro, a galeria fica aberta
 *     erro: 'Não foi possível aplicar o logotipo',
 *     vazio: 'Nenhuma imagem cadastrada.',  // HTML da mensagem sem itens (pode ter link data-config para Configurações)
 *     rotulo: 'Logotipos',             // nome acessível do carrossel
 *   })
 *
 * A grade é montada a cada abertura: os SVGs só são carregados se a galeria for usada e os itens que o usuário
 * salvou depois aparecem sem recarregar a página.
 */
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';

import { byId, fecharPeloFundo } from '#interface/componentes/dom.js';
import { montarCarrossel } from '#interface/componentes/govbr-ds-mod/carrossel/carrossel.js';
import { TELA_PEQUENA } from '#interface/componentes/painel-alternar.js';

/** Miniaturas por página: 3 colunas × 2 linhas; em tela pequena, 1 coluna × 2 linhas (o CSS faz a mesma troca) */
const porPagina = () => (matchMedia(TELA_PEQUENA).matches ? 2 : 6);

function miniatura({ id, nome, src }) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gallery-tile';
    b.dataset.id = id;
    b.innerHTML = '<span class="gallery-thumb"><img alt="" decoding="async"></span><span class="gallery-name"></span>';
    b.querySelector('.gallery-name').textContent = nome;
    b.querySelector('img').src = src;
    return b;
}

export function iniciarGaleria({ dialogo, grade, abrir, fechar, itens, selecionado, escolher, erro, vazio = 'Nenhuma imagem cadastrada.', rotulo = 'Galeria' }) {
    const dlg = byId(dialogo), caixa = byId(grade);

    function montar() {
        const lista = itens(), POR_PAGINA = porPagina();
        if (!lista.length) {
            const p = document.createElement('p');
            p.className = 'gallery-vazia';
            p.innerHTML = `<span>${vazio}</span>`;   // um só item no centro: o espaço antes do link se mantém
            caixa.replaceChildren(p);
            return;
        }
        const paginas = [];
        for (let i = 0; i < lista.length; i += POR_PAGINA) {
            const g = document.createElement('div');
            g.className = 'gallery-grid';
            g.append(...lista.slice(i, i + POR_PAGINA).map(miniatura));
            paginas.push(g);
        }
        const ativo = lista.findIndex(it => selecionado(it.id));
        if (paginas.length === 1) caixa.replaceChildren(paginas[0]);
        else montarCarrossel(caixa, { rotulo, paginas, inicial: ativo < 0 ? 0 : Math.floor(ativo / POR_PAGINA) });
        caixa.querySelectorAll('.gallery-tile').forEach(t => t.classList.toggle('selected', !!selecionado(t.dataset.id)));
    }

    byId(abrir).addEventListener('click', () => { montar(); dlg.showModal(); });
    byId(fechar).addEventListener('click', () => dlg.close());
    fecharPeloFundo(dlg);
    caixa.addEventListener('click', async (e) => {
        const t = e.target.closest('.gallery-tile');
        if (!t) return;
        try { await escolher(t.dataset.id); dlg.close(); }
        catch (err) { showToast(erro + ': ' + err.message, 5000, 'erro'); }
    });
}

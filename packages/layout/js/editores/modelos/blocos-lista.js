import { TIPOS } from '../../nucleo/blocos/tipos.js';
import { rotuloBloco, pageDims } from '../../nucleo/layout/model.js';
import { PAGINA } from './editor-modelos-estado.js';
import { esc } from '../../nucleo/util/texto.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';

/**
 * Lista de blocos: o primeiro item é a Página (fixo, não se remove). Os blocos aparecem do mais à frente (topo)
 * ao mais atrás: a posição na lista decide a sobreposição. Arrastar um item ou usar ▲ ▼ muda a ordem.
 */
export function montarLista(el, estado) {
    const m = estado.modelo, d = pageDims(m.pagina);
    const blocos = estado.blocosDaVista().reverse();   // só os da página selecionada
    el.innerHTML = `<li class="ed-li pagina${estado.selecionado === PAGINA ? ' sel' : ''}" data-id="${PAGINA}" title="A página não pode ser excluída"><span class="ed-li-n">Página</span><small>${m.pagina.tamanho} ${m.pagina.orientacao} · ${d.w}×${d.h} mm</small></li>`
        + blocos.map((b, i) => `<li class="ed-li${estado.selecionado === b.id ? ' sel' : ''}" data-id="${esc(b.id)}" draggable="true"><span class="ed-li-n">${esc(rotuloBloco(b))}</span><small>${rotuloBloco(b) === TIPOS[b.tipo].nome ? '' : esc(TIPOS[b.tipo].nome)}${TIPOS[b.tipo].pagina ? ' · página própria' : ''}</small>
<span class="ed-li-b"><button class="br-button circle small camada-btn" type="button" data-acao="frente" aria-label="Trazer ${esc(rotuloBloco(b))} para frente" title="Trazer para frente" ${i === 0 ? 'disabled' : ''}>${iconeHtml('chevron-up')}</button><button class="br-button circle small camada-btn" type="button" data-acao="tras" aria-label="Enviar ${esc(rotuloBloco(b))} para trás" title="Enviar para trás" ${i === blocos.length - 1 ? 'disabled' : ''}>${iconeHtml('chevron-down')}</button><button class="br-button circle small camada-btn is-excluir" type="button" data-acao="del" aria-label="Excluir ${esc(rotuloBloco(b))}" title="Excluir bloco">${iconeHtml('trash-can')}</button></span></li>`).join('');
    el.querySelectorAll('.ed-li').forEach(li => {
        const id = li.dataset.id;
        li.addEventListener('click', (ev) => {
            const a = ev.target.closest('button');
            if (!a) { estado.selecionar(id); return; }
            const k = blocos.findIndex(b => b.id === id), glob = (bid) => m.blocos.findIndex(b => b.id === bid);
            if (a.dataset.acao === 'del') estado.remover(id);
            else if (a.dataset.acao === 'frente' && k > 0) estado.reordenar(id, glob(blocos[k - 1].id));   // a lista está do topo ao fundo
            else if (a.dataset.acao === 'tras' && k < blocos.length - 1) estado.reordenar(id, glob(blocos[k + 1].id));
        });
        if (id === PAGINA) return;
        li.addEventListener('dragstart', (ev) => { ev.dataTransfer.setData('text/x-ordem', id); ev.dataTransfer.effectAllowed = 'move'; });
        li.addEventListener('dragover', (ev) => { if (ev.dataTransfer.types.includes('text/x-ordem')) { ev.preventDefault(); li.classList.add('alvo'); } });
        li.addEventListener('dragleave', () => li.classList.remove('alvo'));
        li.addEventListener('drop', (ev) => {
            const de = ev.dataTransfer.getData('text/x-ordem'); li.classList.remove('alvo');
            if (!de || de === id) return; ev.preventDefault();
            estado.reordenar(de, m.blocos.findIndex(b => b.id === id));   // assume a posição do alvo
        });
    });
}

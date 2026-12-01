import { esc } from '../util/texto.js';

/** Título de um bloco, editável ao clicar no layout. O texto editado (st.titulosBloco[id]) vale mais que o padrão. */
export const MAX_TITULO = 80;
export function tituloBloco(b, st, padrao, tag = 'h4') {
    const ed = ((st && st.titulosBloco) || {})[b.id];
    const t = ed || padrao;
    return t ? `<${tag}><span class="ed-clique" data-ed="bloco-titulo" data-bloco="${esc(b.id)}" data-padrao="${esc(padrao || '')}" title="Clique para editar o título">${esc(t)}</span></${tag}>` : '';
}
export function limparTitulosBloco(raw) {
    const o = {};
    Object.entries(raw && typeof raw === 'object' ? raw : {}).forEach(([k, v]) => {
        const t = String(v || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TITULO);
        if (t) o[String(k).slice(0, 120)] = t;
    });
    return o;
}

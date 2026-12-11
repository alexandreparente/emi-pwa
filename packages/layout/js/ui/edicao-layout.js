import { limparTitulosBloco } from '../nucleo/blocos/titulo.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Textos do layout editáveis ao clicar (como as descrições e os títulos de seção do EMIPhoto): o elemento `.ed-clique`
 * do desenho vira um campo de texto (cursor onde se clicou); Enter ou sair do campo confirma, Esc desiste. Hoje: os títulos dos blocos (`data-ed="bloco-titulo"`, em state.titulosBloco[id]).
 *
 * Texto vazio volta ao título padrão. O desenho é refeito (aoMudar) depois de confirmar.
 */
export function initEdicaoNoLayout({ raiz, aoMudar }) {
    raiz.addEventListener('click', (ev) => {
        const el = ev.target.closest('.ed-clique');
        if (!el || el.isContentEditable) return;
        const original = el.textContent, bloco = el.dataset.bloco;
        el.contentEditable = 'plaintext-only';
        if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
        el.focus();
        // o cursor fica onde se clicou (como nos textos do relatório do EMIPhoto); o texto não é selecionado
        const sel = getSelection(), pos = document.caretPositionFromPoint ? document.caretPositionFromPoint(ev.clientX, ev.clientY) : null;
        const r = document.createRange();
        if (pos && el.contains(pos.offsetNode)) { r.setStart(pos.offsetNode, pos.offset); r.collapse(true); } else { r.selectNodeContents(el); r.collapse(false); }
        sel.removeAllRanges(); sel.addRange(r);
        let pronto = false;
        const fim = (salvar) => {
            if (pronto) return; pronto = true;
            el.removeEventListener('keydown', tecla); el.removeEventListener('blur', sair);
            el.removeAttribute('contenteditable');
            if (!salvar) { el.textContent = original; return; }
            const v = limparTitulosBloco({ [bloco]: el.textContent })[bloco] || '';
            if ((v || el.dataset.padrao) === original) return;
            const t = { ...state.titulosBloco }; if (v) t[bloco] = v; else delete t[bloco];
            state.titulosBloco = t; aoMudar();
        };
        const tecla = (e) => {
            if (e.key === 'Enter') { e.preventDefault(); fim(true); el.blur(); }
            else if (e.key === 'Escape') { e.preventDefault(); fim(false); el.blur(); }
        };
        const sair = () => fim(true);
        el.addEventListener('keydown', tecla); el.addEventListener('blur', sair);
    });
}

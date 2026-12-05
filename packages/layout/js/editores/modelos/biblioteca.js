import { TIPOS, ORDEM_BIBLIOTECA } from '../../nucleo/blocos/tipos.js';
import { MAX_BLOCOS } from '../../nucleo/layout/model.js';
import { esc } from '../../nucleo/util/texto.js';

/** Ícone (Font Awesome solid) de cada tipo de bloco */
export const ICONES_BLOCOS = {
    mapa: 'map', localizacao: 'location-dot', legenda: 'list-ul', titulo: 'heading', timbre: 'landmark', logotipo: 'registered', texto: 'font',
    dadosCartograficos: 'globe', dados: 'clipboard-list', responsavel: 'address-card', fontes: 'database', cenas: 'file-image', notas: 'note-sticky',
    norte: 'compass', escala: 'ruler-horizontal', tabela: 'table', imagem: 'image', moldura: 'square', rodape: 'grip-lines'
};

/** Caixa de ferramentas: grade de botões quadrados com ícone. Clicar adiciona no canto da área útil; arrastar para o canvas adiciona onde soltar */
export function montarBiblioteca(el, estado, aoAdicionar) {
    el.innerHTML = ORDEM_BIBLIOTECA.filter(t => TIPOS[t]).map(t => {
        const usado = !estado.podeAdicionar(t);
        const nome = TIPOS[t].nome;
        const existe = estado.modelo.blocos.some(x => x.tipo === t);
        const dica = usado ? (TIPOS[t].unico && existe ? 'Já existe no layout (só pode haver um)' : estado.modelo.blocos.length >= MAX_BLOCOS ? 'Limite de blocos atingido' : 'A página da tabela só recebe a tabela') : (TIPOS[t].ligado || 'Clique ou arraste para a página selecionada');
        const titulo = `${nome}${TIPOS[t].unico ? ' (único)' : ''}\n${dica}`;
        return `<button type="button" class="ed-bib-item botao-ferramenta" data-tipo="${t}" draggable="${!usado}" ${usado ? 'aria-disabled="true"' : ''} data-tip="${esc(titulo)}" aria-label="${esc(nome)}"><span aria-hidden="true" class="icone icone-${ICONES_BLOCOS[t] || 'square'}"></span></button>`;
    }).join('');
    el.querySelectorAll('.ed-bib-item').forEach(b => {
        b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') !== 'true') aoAdicionar(b.dataset.tipo); });
        b.addEventListener('dragstart', (ev) => { if (b.getAttribute('aria-disabled') === 'true') { ev.preventDefault(); return; } ev.dataTransfer.setData('text/x-bloco', b.dataset.tipo); ev.dataTransfer.effectAllowed = 'copy'; });
    });
}

/** Dica própria dos botões (fundo branco, texto preto): a dica nativa do navegador some sobre o fundo claro e fica ilegível */
let dica = null;
export function ligarDicas(el) {
    const dlg = el.closest('dialog') || document.body;
    const mostrar = (b) => {
        if (!dica) { dica = document.createElement('div'); dica.className = 'ed-dica'; dica.setAttribute('role', 'tooltip'); }
        dlg.appendChild(dica); const [t1, ...resto] = b.dataset.tip.split('\n'); dica.innerHTML = `<strong>${esc(t1)}</strong>${resto.length ? "<br>" + esc(resto.join(" ")) : ""}`; dica.hidden = false;
        const r = b.getBoundingClientRect();
        dica.style.left = Math.max(4, Math.min(r.left, innerWidth - dica.offsetWidth - 4)) + 'px';
        dica.style.top = (r.bottom + 6) + 'px';
    };
    const esconder = () => { if (dica) dica.hidden = true; };
    el.addEventListener('pointerover', (ev) => { const b = ev.target.closest('.ed-bib-item'); if (b) mostrar(b); else esconder(); });
    el.addEventListener('pointerleave', esconder);
    el.addEventListener('focusin', (ev) => { const b = ev.target.closest('.ed-bib-item'); if (b) mostrar(b); });
    el.addEventListener('focusout', esconder);
    el.addEventListener('dragstart', esconder);
}

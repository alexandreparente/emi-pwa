import { marcarEstouros } from '../nucleo/render/estouro.js';
import { rotuloBloco } from '../nucleo/layout/model.js';
import { textoMedida } from '../nucleo/util/dados-auto.js';
import { formatNumberPt } from '../nucleo/geo/format.js';
import { refreshSelect } from '../../componentes/govbr-ds-mod/select/select.js';
import { byId as $ } from '../../componentes/dom.js';
import { esc } from '../nucleo/util/texto.js';
import { state } from '../nucleo/estado.js';
import { atualizarLegendaColunas } from './legenda-colunas.js';

/** Estado da tela que decorre do documento calculado: avisos, escala, contador e cartões sem bloco no modelo (chamado a cada render) */

const DIST_DIVISA_AVISO = 1000;   // m

/** Blocos cujo conteúdo não cabe na caixa: marca em vermelho na tela e avisa na barra lateral */
export function avisarEstouro() {
    const marcados = marcarEstouros($('report-pages')), nomes = marcados.map(id => { const b = state.modelo.blocos.find(x => x.id === id); return b ? rotuloBloco(b) : id; });
    const leg = state.modelo.blocos.find(b => b.tipo === 'legenda');
    $('legenda-colunas-aviso').hidden = !(leg && marcados.includes(leg.id));
    const el = $('avisos-layout');
    // centroide perto da divisa do município (a malha do IBGE é simplificada): o aviso fica aqui, não mais sob o mapa de localização
    const perto = (state.modelo.blocos || []).filter(b => b.tipo === 'localizacao' && (b.props || {}).enquadramento !== 'estado')
        .map(b => (state.localizacoes || {})[b.id]).find(L => L && L.svg && L.distDivisaM < DIST_DIVISA_AVISO);
    const avisoDivisa = perto ? `<p class="aviso">Atenção: o centroide está a ${Math.round(perto.distDivisaM)} m da divisa municipal (malha simplificada); confira o município.</p>` : '';
    if (el) el.innerHTML = avisoDivisa + (nomes.length ? `<p class="aviso">O conteúdo não cabe nos blocos: ${nomes.map(esc).join(', ')}. Aumente o bloco no editor do modelo ou reduza o conteúdo.</p>` : '');
}

export function atualizarEscala() {
    const sel = $('escala'), atual = String(state.escala || 0);
    const html = [`<option value="0">Automática${state.doc && state.doc.escalaAuto ? ' (1:' + formatNumberPt(state.doc.escala) + ')' : ''}</option>`]
        .concat(state.escalas.map(e => `<option value="${e}">1:${formatNumberPt(e)}</option>`)).join('');
    if (sel.innerHTML !== html) sel.innerHTML = html;
    if (sel.value !== atual || sel.dataset.sig !== html) { sel.value = atual; sel.dataset.sig = html; refreshSelect(sel); }
    const info = [];
    if (state.doc && state.doc.overflow) info.push('Os dados são maiores que a maior moldura: use uma escala menor ou outro modelo.');
    $('escala-info').textContent = info.join(' ');
}

/** Texto do contador: o que a camada principal tem e a medida dela */
function contadorDoc(doc) {
    const n = doc.principal.length, m = doc.medida;
    if (m.tipo === 'poligono') return `${n} polígono(s) · ${formatNumberPt(m.valor, 2)} ha`;
    if (m.tipo === 'linha') return `${n} linha(s) · ${textoMedida(m)}`;
    return textoMedida(m);
}

/** Contador, botões e cartões que dependem de haver dados */
export function atualizarEstado(notas) {
    const tem = !!state.doc;
    const tag = $('feature-counter');
    tag.textContent = tem ? contadorDoc(state.doc) : 'Sem dados';
    tag.classList.toggle('active', tem);
    document.querySelectorAll('fieldset[data-needs-data]').forEach(f => { f.disabled = !tem; });
    $('salvar').disabled = !tem; $('report-print-btn').disabled = !tem;
    atualizarCartoesDoModelo(notas);
    atualizarLegendaColunas();
}

/** Cartão cujo bloco o modelo em uso não tem fica inativo (cinza, sem foco nem clique) e avisa o motivo */
function atualizarCartoesDoModelo(notas) {
    if (notas) notas.atualizar();   // o editor de modelos pode ter criado, renomeado ou excluído blocos Notas
    const tipos = new Set(((state.modelo && state.modelo.blocos) || []).map(b => b.tipo));
    document.querySelectorAll('.br-card[data-requer-bloco]').forEach(card => {
        const precisa = card.dataset.requerBloco.split(' ');
        const inativo = !!state.modelo && !precisa.some(t => tipos.has(t));
        card.classList.toggle('is-inativo', inativo);
        card.setAttribute('aria-disabled', inativo ? 'true' : 'false');
        card.querySelectorAll('.card-content:not([data-nota-inativo])').forEach(c => { c.inert = inativo; });
        let nota = card.querySelector('[data-nota-inativo]');
        if (inativo && !nota) {
            nota = document.createElement('p');
            nota.className = 'sidebar-lock-note card-content';
            nota.dataset.notaInativo = '';
            nota.textContent = 'O modelo selecionado não tem este bloco.';
            card.appendChild(nota);
        }
        if (nota) nota.hidden = !inativo;
    });
}

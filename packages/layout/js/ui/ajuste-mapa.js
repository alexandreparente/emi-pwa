import { abrirBarraDoMapa, botaoDaBarra } from '#interface/ui/barra-mapa.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { renderBloco } from '../nucleo/blocos/blocos-registro.js';
import { centroDoMapa } from '../nucleo/layout/compute.js';
import { frameBox } from '../nucleo/geo/scale.js';
import { rotuloBloco } from '../nucleo/layout/model.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Mover os mapas do layout, como no EMIPhoto: clicar num mapa abre uma barra flutuante com a mão. Não há zoom: o mapa obedece à
 * escala. Só um mapa por vez; ao salvar, o centro fica em state.enquadramentos[id] e o layout é refeito (a imagem de fundo é lida
 * para o lugar novo). Durante o ajuste a imagem já lida acompanha o mapa, e a área que ela não cobre fica sem fundo.
 * Enquanto se arrasta, só o conteúdo do mapa é deslocado; a grade e as coordenadas são refeitas ao soltar.
 */
const PASSO_SETA_MM = 5, TOQUE_PX = 6;
let raiz = null, aoMudar = () => {};
/** Mapa em ajuste: { id, centro (UTM), base, automatico, mudou, barra, mao } */
let aberto = null;

const blocoDe = (id) => ((state.modelo && state.modelo.blocos) || []).find(b => b.id === id && b.tipo === 'mapa');
const molduraDe = (id) => state.doc && state.doc.molduras.find(m => m.id === id);
const caixaDe = (id) => raiz.querySelector(`.bk-mapa[data-bloco="${CSS.escape(id)}"]`);
const maoLigada = () => aberto.mao.getAttribute('aria-pressed') === 'true';

/** Desenha o mapa em ajuste no centro dado (o do ajuste ou, ao sair, o salvo) */
function desenhar(id, centro) {
    const caixa = caixaDe(id), fr = molduraDe(id);
    if (!caixa || !fr) return;
    const nova = { ...fr, quadro: frameBox(centro, fr.mapW, fr.mapH, fr.escala), quadroImagem: fr.quadro };
    const doc = { ...state.doc, molduras: state.doc.molduras.map(m => (m === fr ? nova : m)) };
    caixa.querySelector('.bk-in').innerHTML = renderBloco(blocoDe(id), { modelo: state.modelo, doc, st: state });
}

function marcar(ligado) {
    const caixa = caixaDe(aberto.id);
    if (!caixa) return;
    caixa.classList.toggle('em-ajuste', ligado);
    caixa.classList.toggle('com-mao', ligado && maoLigada());
}

/** Desloca o centro pelo arraste (mm no papel, para a direita e para baixo) */
function mover(dx, dy) {
    const m = molduraDe(aberto.id).escala / 1000;
    aberto.centro = [aberto.centro[0] - dx * m, aberto.centro[1] + dy * m];
    aberto.mudou = true; aberto.automatico = false;
}

function abrir(id) {
    const { base } = state.doc;
    const mao = botaoDaBarra('hand', 'Mover o mapa', () => { mao.setAttribute('aria-pressed', String(!maoLigada())); marcar(true); });
    mao.setAttribute('aria-pressed', 'true');
    const barra = abrirBarraDoMapa(mao, botaoDaBarra('expand', 'Centralizar', centralizar), botaoDaBarra('xmark', 'Cancelar', cancelar), botaoDaBarra('floppy-disk', 'Salvar', salvar));
    aberto = { id, centro: centroDoMapa(state.enquadramentos, id, base), base, automatico: false, mudou: false, barra, mao };
    $('report-print-btn').disabled = true;   // o papel sai com o que está salvo: antes de imprimir, salvar ou cancelar
    marcar(true);
}

function fechar() {
    marcar(false);
    aberto.barra.remove();
    aberto = null;
    $('report-print-btn').disabled = !state.doc;
}

function centralizar() {
    aberto.centro = aberto.base.centro;
    aberto.mudou = aberto.automatico = true;
    desenhar(aberto.id, aberto.centro);
}

function cancelar() {
    const { id, mudou } = aberto, fr = molduraDe(id);
    fechar();
    if (mudou && fr) desenhar(id, centroDoMapa(state.enquadramentos, id, state.doc.base));
    const caixa = caixaDe(id);
    if (caixa) caixa.focus({ preventScroll: true });
}

function salvar() {
    const { id, centro, base, automatico, mudou } = aberto;
    if (!mudou) { cancelar(); return; }
    const { [id]: _antes, ...outros } = state.enquadramentos;
    state.enquadramentos = automatico ? outros : { ...outros, [id]: { centro, base } };
    fechar();
    aoMudar();
}

/** Depois de cada desenho do layout (main.js): torna os mapas clicáveis e retoma o ajuste em andamento no mapa refeito */
export function aoDesenharPaginas() {
    raiz.querySelectorAll('.bk-mapa:not(.ph)').forEach(c => {
        const nome = 'Mover o mapa ' + rotuloBloco(blocoDe(c.dataset.bloco));
        c.tabIndex = 0;
        c.setAttribute('role', 'button');
        c.setAttribute('aria-label', nome);
        c.title = 'Mover o mapa';
        c.classList.add('mapa-ajustavel');
    });
    if (!aberto) return;
    // outra camada principal ou outro modelo: o ajuste não vale mais
    const mesmo = caixaDe(aberto.id) && state.doc && centroDoMapa({ x: aberto }, 'x', state.doc.base) === aberto.centro;
    if (!mesmo) { fechar(); return; }
    $('report-print-btn').disabled = true;
    desenhar(aberto.id, aberto.centro);
    marcar(true);
}

/** Arraste do mapa em ajuste; o que se vê acompanha o ponteiro e o mapa é refeito ao soltar */
function ligarArraste() {
    let arraste = null;
    const mm = (e) => { const r = arraste.svg.getBoundingClientRect(), k = arraste.larguraMm / r.width; return [(e.clientX - arraste.x) * k, (e.clientY - arraste.y) * k]; };
    raiz.addEventListener('pointerdown', (e) => {
        const caixa = e.target.closest('.bk-mapa.com-mao');
        if (!caixa || e.button !== 0 || !e.isPrimary) return;
        const svg = caixa.querySelector('svg.mp');
        arraste = { x: e.clientX, y: e.clientY, svg, larguraMm: svg.viewBox.baseVal.width, id: aberto.id };
        caixa.setPointerCapture(e.pointerId);
    });
    // com a mão ligada, o arraste é do mapa, não da rolagem da pré-visualização
    raiz.addEventListener('mousedown', (e) => { if (e.target.closest('.bk-mapa.com-mao')) { e.preventDefault(); e.stopPropagation(); } });
    raiz.addEventListener('pointermove', (e) => {
        if (!arraste) return;
        const [dx, dy] = mm(e);
        arraste.svg.classList.add('movendo');
        arraste.svg.querySelectorAll('.mp-conteudo').forEach(g => g.setAttribute('transform', `translate(${dx} ${dy})`));
    });
    const soltar = (vale) => (e) => {
        if (!arraste) return;
        const [dx, dy] = mm(e), mesmo = aberto && aberto.id === arraste.id && arraste.svg.isConnected;
        arraste = null;
        if (!mesmo) return;
        if (vale && (dx || dy)) mover(dx, dy);
        desenhar(aberto.id, aberto.centro);
    };
    raiz.addEventListener('pointerup', soltar(true));
    raiz.addEventListener('pointercancel', soltar(false));
}

export function initAjusteDeMapas(o) {
    raiz = o.raiz; aoMudar = o.aoMudar;
    ligarArraste();
    const tocar = (caixa) => {
        if (!caixa || (aberto && aberto.id === caixa.dataset.bloco)) return;
        if (aberto) salvar();   // outro mapa: o ajuste do anterior é salvo
        abrir(caixa.dataset.bloco);
    };
    let inicio = null;
    raiz.addEventListener('pointerdown', (e) => { inicio = [e.clientX, e.clientY]; });
    raiz.addEventListener('click', (e) => {
        if (inicio && Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) > TOQUE_PX) return;   // arrastar a página não abre o ajuste
        tocar(e.target.closest('.mapa-ajustavel'));
    });
    raiz.addEventListener('keydown', (e) => {
        if (!aberto && (e.key === 'Enter' || e.key === ' ') && e.target.matches('.mapa-ajustavel')) { e.preventDefault(); tocar(e.target); }
    });
    document.addEventListener('keydown', (e) => {
        if (!aberto) return;
        const caixa = caixaDe(aberto.id);
        if (!((caixa && caixa.contains(e.target)) || aberto.barra.contains(e.target) || e.target === document.body)) return;
        const seta = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (e.key === 'Escape') cancelar();
        else if (seta) { mover(seta[0] * PASSO_SETA_MM, seta[1] * PASSO_SETA_MM); desenhar(aberto.id, aberto.centro); }
        else return;
        e.preventDefault();
    });
    // Ctrl+P com o ajuste aberto: sai o que está salvo, igual à georreferência gravada no PDF
    window.addEventListener('beforeprint', () => { if (aberto) cancelar(); });
}

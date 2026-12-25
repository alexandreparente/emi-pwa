import { abrirBarraDoMapa, botaoDaBarra } from '#interface/ui/barra-mapa.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { renderBloco } from '../nucleo/blocos/blocos-registro.js';
import { TODOS_OS_MAPAS, centroDoMapa, mesmaBase } from '../nucleo/layout/compute.js';
import { frameBox } from '../nucleo/geo/scale.js';
import { rotuloBloco } from '../nucleo/layout/model.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Mover os mapas do layout, como no EMIPhoto: clicar num mapa abre uma barra flutuante com a mão. Não há zoom: o mapa obedece à
 * escala. Com a corrente ligada (state.mapasJuntos, o padrão), todos os mapas do layout ficam no mesmo centro e se movem juntos;
 * desligada, só o mapa clicado. Ao salvar, os centros ficam em state.enquadramentos e o layout é refeito (a imagem de fundo é lida
 * para o lugar novo). Durante o ajuste a imagem já lida acompanha o mapa, e a área que ela não cobre fica sem fundo.
 * Enquanto se arrasta, só o conteúdo do mapa é deslocado; a grade e as coordenadas são refeitas ao soltar.
 */
const PASSO_SETA_MM = 5, TOQUE_PX = 6;
let raiz = null, aoMudar = () => {};
/** Ajuste em andamento: { id: o mapa clicado ou arrastado, juntos, centros: { [id]: centro UTM, ou null = automático }, base, mudou, barra, mao, correntes } */
let aberto = null;

const blocoDe = (id) => ((state.modelo && state.modelo.blocos) || []).find(b => b.id === id && b.tipo === 'mapa');
const molduraDe = (id) => state.doc && state.doc.molduras.find(m => m.id === id);
const caixaDe = (id) => raiz.querySelector(`.bk-mapa[data-bloco="${CSS.escape(id)}"]`);
const idsDosMapas = () => state.doc.molduras.map(m => m.id);
/** Os mapas que o ajuste move */
const alvos = () => (aberto.juntos ? idsDosMapas() : [aberto.id]);
const centroEmAjuste = (id) => aberto.centros[id] || aberto.base.centro;
const maoLigada = () => aberto.mao.getAttribute('aria-pressed') === 'true';

/** Desenha o mapa em ajuste no centro dado (o do ajuste ou, ao sair, o salvo) */
function desenhar(id, centro) {
    const caixa = caixaDe(id), fr = molduraDe(id);
    if (!caixa || !fr) return;
    const nova = { ...fr, quadro: frameBox(centro, fr.mapW, fr.mapH, fr.escala), quadroImagem: fr.quadro };
    const doc = { ...state.doc, molduras: state.doc.molduras.map(m => (m === fr ? nova : m)) };
    caixa.querySelector('.bk-in').innerHTML = renderBloco(blocoDe(id), { modelo: state.modelo, doc, st: state });
}

const desenharAjuste = () => idsDosMapas().forEach(id => desenhar(id, centroEmAjuste(id)));

function marcar(ligado) {
    const ids = ligado ? alvos() : [];
    raiz.querySelectorAll('.bk-mapa').forEach(c => {
        const alvo = ids.includes(c.dataset.bloco);
        c.classList.toggle('em-ajuste', alvo);
        c.classList.toggle('com-mao', alvo && maoLigada());
    });
}

/** Põe os mapas em ajuste no centro dado (null = automático) */
function levarPara(centro) {
    alvos().forEach(id => { aberto.centros[id] = centro; });
    aberto.mudou = true;
}

/** Desloca o centro pelo arraste (mm no papel, para a direita e para baixo) */
function mover(dx, dy) {
    const m = molduraDe(aberto.id).escala / 1000;
    const [e, n] = centroEmAjuste(aberto.id);
    levarPara([e - dx * m, n + dy * m]);
}

/** Corrente: ligada, todos os mapas vão para o centro do mapa em ajuste; desligada, os outros ficam onde estão */
function ligarCorrente(juntos) {
    if (aberto.juntos === juntos) return;
    aberto.juntos = juntos;
    aberto.mudou = true;
    if (juntos) levarPara(aberto.centros[aberto.id]);
    mostrarCorrente();
    desenharAjuste();
    marcar(true);
}

function mostrarCorrente() {
    aberto.correntes.forEach((b, i) => b.setAttribute('aria-pressed', String(aberto.juntos === (i === 0))));
}

function abrir(id) {
    const { base } = state.doc;
    const mao = botaoDaBarra('hand', 'Mover o mapa', () => { mao.setAttribute('aria-pressed', String(!maoLigada())); marcar(true); });
    mao.setAttribute('aria-pressed', 'true');
    const ids = idsDosMapas();
    const correntes = ids.length > 1 ? [botaoDaBarra('link', 'Mover todos os mapas juntos', () => ligarCorrente(true)), botaoDaBarra('link-slash', 'Mover só este mapa', () => ligarCorrente(false))] : [];
    const barra = abrirBarraDoMapa(mao, ...correntes, botaoDaBarra('expand', 'Centralizar', centralizar), botaoDaBarra('xmark', 'Cancelar', cancelar), botaoDaBarra('floppy-disk', 'Salvar', salvar));
    const centros = Object.fromEntries(ids.map(i => { const c = centroDoMapa(state.enquadramentos, i, base); return [i, c === base.centro ? null : c]; }));
    aberto = { id, juntos: state.mapasJuntos, centros, base, mudou: false, barra, mao, correntes };
    mostrarCorrente();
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
    levarPara(null);
    desenharAjuste();
}

function cancelar() {
    const { id, mudou } = aberto;
    fechar();
    if (mudou && state.doc) idsDosMapas().forEach(i => desenhar(i, centroDoMapa(state.enquadramentos, i, state.doc.base)));
    const caixa = caixaDe(id);
    if (caixa) caixa.focus({ preventScroll: true });
}

function salvar() {
    const { id, juntos, centros, base, mudou } = aberto;
    if (!mudou) { cancelar(); return; }
    // juntos: um centro só, para todos (também os de outro modelo); separados: um por mapa
    const novos = juntos ? [[TODOS_OS_MAPAS, centros[id]]] : Object.entries(centros);
    state.enquadramentos = Object.fromEntries(novos.filter(([, c]) => c).map(([i, centro]) => [i, { centro, base }]));
    state.mapasJuntos = juntos;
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
    const mesmo = state.doc && caixaDe(aberto.id) && idsDosMapas().join() === Object.keys(aberto.centros).join() && mesmaBase(aberto.base, state.doc.base);
    if (!mesmo) { fechar(); return; }
    $('report-print-btn').disabled = true;
    desenharAjuste();
    marcar(true);
}

/** Arraste do mapa em ajuste (com a corrente ligada, de qualquer um deles, e os outros acompanham); o que se vê acompanha o ponteiro e o mapa é refeito ao soltar */
function ligarArraste() {
    let arraste = null;
    const mm = (e) => { const r = arraste.svg.getBoundingClientRect(), k = arraste.larguraMm / r.width; return [(e.clientX - arraste.x) * k, (e.clientY - arraste.y) * k]; };
    raiz.addEventListener('pointerdown', (e) => {
        const caixa = e.target.closest('.bk-mapa.com-mao');
        if (!caixa || e.button !== 0 || !e.isPrimary) return;
        aberto.id = caixa.dataset.bloco;
        const svg = caixa.querySelector('svg.mp');
        arraste = { x: e.clientX, y: e.clientY, svg, larguraMm: svg.viewBox.baseVal.width, id: aberto.id };
        caixa.setPointerCapture(e.pointerId);
    });
    // com a mão ligada, o arraste é do mapa, não da rolagem da pré-visualização
    raiz.addEventListener('mousedown', (e) => { if (e.target.closest('.bk-mapa.com-mao')) { e.preventDefault(); e.stopPropagation(); } });
    raiz.addEventListener('pointermove', (e) => {
        if (!arraste) return;
        const [dx, dy] = mm(e);
        if (!aberto || !arraste.svg.isConnected) return;
        const escala = molduraDe(arraste.id).escala;
        alvos().forEach(id => {
            const svg = caixaDe(id).querySelector('svg.mp'), k = escala / molduraDe(id).escala;   // o mesmo deslocamento no terreno
            svg.classList.add('movendo');
            svg.querySelectorAll('.mp-conteudo').forEach(g => g.setAttribute('transform', `translate(${dx * k} ${dy * k})`));
        });
    });
    const soltar = (vale) => (e) => {
        if (!arraste) return;
        const [dx, dy] = mm(e), mesmo = aberto && aberto.id === arraste.id && arraste.svg.isConnected;
        arraste = null;
        if (!mesmo) return;
        if (vale && (dx || dy)) mover(dx, dy);
        desenharAjuste();
    };
    raiz.addEventListener('pointerup', soltar(true));
    raiz.addEventListener('pointercancel', soltar(false));
}

export function initAjusteDeMapas(o) {
    raiz = o.raiz; aoMudar = o.aoMudar;
    ligarArraste();
    const tocar = (caixa) => {
        if (!caixa || caixa.classList.contains('em-ajuste')) return;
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
        if (!(e.target.closest('.em-ajuste') || aberto.barra.contains(e.target) || e.target === document.body)) return;
        const seta = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (e.key === 'Escape') cancelar();
        else if (seta) { mover(seta[0] * PASSO_SETA_MM, seta[1] * PASSO_SETA_MM); desenharAjuste(); }
        else return;
        e.preventDefault();
    });
    // Ctrl+P com o ajuste aberto: sai o que está salvo, igual à georreferência gravada no PDF
    window.addEventListener('beforeprint', () => { if (aberto) cancelar(); });
}

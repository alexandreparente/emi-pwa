import { rpPages, rpPrint } from '../ui/elementos.js';
import { bus, requestRefresh } from '../nucleo/aplicativo-estado.js';
import { pintorDoMapa } from './draw.js';
import { apagarAjuste, guardarAjuste } from './enquadramentos.js';
import { abrirMapaInterativo, enquadrar } from './mapa-ol.js';
import { desenharCredito, provedorAtual } from './tiles.js';

/**
 * Ajuste dos mapas do relatório: tocar num mapa o torna interativo, com uma barra flutuante. Só um por vez; ao salvar, ficam guardados o
 * centro e o zoom (enquadramentos.js) e o relatório refaz a imagem. O mapa interativo tem o tamanho da imagem impressa, reduzido por
 * transform até cobrir o quadro como ela: o que se vê é o que sai.
 */
const PASSO_ZOOM = 0.5, PASSO_SETA = 60;
/** Quadro da página → o que o mapa dele mostra ({ chave, conteudo, vista, pontos, area }, de pages.js) */
const mapas = new WeakMap();
let aberto = null, reabrir = null;

/** Torna ajustável o quadro de um mapa (report/pages-dom.js) */
export function ligarAjuste(quadro, mapa) {
    mapas.set(quadro, mapa);
    quadro.classList.add('rp-ajustavel');
    quadro.tabIndex = 0;
    quadro.setAttribute('role', 'button');
    quadro.setAttribute('aria-label', 'Ajustar o enquadramento do mapa');
    quadro.title = 'Ajustar o enquadramento do mapa';
}

function botao(icone, texto, acao) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toolbar-btn';
    b.title = texto;
    b.setAttribute('aria-label', texto);
    const i = document.createElement('span');
    i.className = 'icone icone-' + icone;
    i.setAttribute('aria-hidden', 'true');
    b.appendChild(i);
    b.addEventListener('click', acao);
    return b;
}

function criarBarra() {
    const barra = document.createElement('div');
    barra.className = 'viewport-toolbar barra-flutuante mapa-barra';
    barra.setAttribute('role', 'toolbar');
    barra.setAttribute('aria-label', 'Ajuste do mapa');
    const mao = botao('hand', 'Mover o mapa', () => ligarMao(mao.getAttribute('aria-pressed') !== 'true'));
    barra.append(mao, botao('plus', 'Aproximar', () => aproximar(PASSO_ZOOM)), botao('minus', 'Afastar', () => aproximar(-PASSO_ZOOM)),
        botao('expand', 'Enquadrar tudo', enquadrarTudo), botao('xmark', 'Cancelar', cancelar), botao('floppy-disk', 'Salvar', salvar));
    document.querySelector('.preview-workspace').appendChild(barra);
    return { barra, mao };
}

function ligarMao(ligada) {
    aberto.mao.setAttribute('aria-pressed', String(ligada));
    aberto.alvo.classList.toggle('com-mao', ligada);
    aberto.mapa.mao(ligada);
}

function aproximar(passo) { aberto.mudou = true; aberto.automatico = false; aberto.mapa.aproximar(passo); }

/** Volta ao enquadramento automático, o mesmo de um mapa sem ajuste */
function enquadrarTudo() {
    const { area, conteudo } = aberto.dados;
    aberto.mudou = aberto.automatico = true;
    aberto.mapa.irPara(enquadrar(area, conteudo.W, conteudo.H));
}

function abrir(quadro) {
    const dados = mapas.get(quadro), { W, H } = dados.conteudo;
    const alvo = document.createElement('div'), sobre = document.createElement('canvas');
    alvo.className = 'rp-mapa-ajuste';
    sobre.width = W; sobre.height = H;
    alvo.style.width = W + 'px'; alvo.style.height = H + 'px';
    alvo.style.setProperty('--escala', Math.max(quadro.clientWidth / W, quadro.clientHeight / H));
    quadro.classList.add('em-ajuste');
    quadro.appendChild(alvo);
    const pintar = pintorDoMapa(dados.conteudo), ctx = sobre.getContext('2d'), provedor = provedorAtual();
    const mapa = abrirMapaInterativo(alvo, W, H, dados.vista, provedor, (vista) => {
        ctx.clearRect(0, 0, W, H);
        ctx.save();
        desenharCredito(ctx, W, H, provedor.attr);
        ctx.restore();
        pintar(ctx, vista);
    });
    alvo.appendChild(sobre);
    aberto = { quadro, dados, alvo, mapa, pintar, mudou: false, automatico: false, ...criarBarra() };
    ligarMao(true);
    const mexeu = () => { if (aberto && aberto.mao.getAttribute('aria-pressed') === 'true') { aberto.mudou = true; aberto.automatico = false; } };
    alvo.addEventListener('pointermove', (e) => { if (e.buttons) mexeu(); });
    // com a mão ligada, o arraste e a roda são do mapa, não da rolagem nem do zoom da pré-visualização
    alvo.addEventListener('mousedown', (e) => { if (alvo.classList.contains('com-mao')) e.stopPropagation(); });
    alvo.addEventListener('wheel', (e) => { if (alvo.classList.contains('com-mao')) { mexeu(); e.stopPropagation(); } });
}

/** Tira o mapa interativo da página e a barra */
function fechar() {
    aberto.mapa.fechar();
    aberto.pintar.fim();
    aberto.alvo.remove();
    aberto.barra.remove();
    aberto.quadro.classList.remove('em-ajuste');
    aberto = null;
}

function cancelar() { const { quadro } = aberto; fechar(); quadro.focus({ preventScroll: true }); }

/** Guarda o que foi mudado; devolve se é preciso refazer o relatório */
function guardar() {
    const { dados, mudou, automatico, mapa } = aberto;
    if (!mudou) return false;
    if (automatico) apagarAjuste(dados.chave); else guardarAjuste(dados.chave, dados.pontos, mapa.ler());
    aberto.mudou = false;
    return true;
}

function salvar() {
    if (!guardar()) { cancelar(); return; }
    reabrir = null;
    aberto.barra.hidden = true;
    aberto.salvando = true;   // o mapa fica na página até a imagem nova chegar
    aberto.mapa.mao(false);
    requestRefresh();
}

export function initAjusteDeMapas() {
    const tocar = (quadro) => {
        if (!quadro || !mapas.has(quadro) || (aberto && (aberto.quadro === quadro || aberto.salvando))) return;
        if (!aberto) abrir(quadro);
        else {
            // outro mapa: o ajuste do anterior é salvo e o novo abre quando o relatório for refeito
            salvar();
            if (aberto) reabrir = mapas.get(quadro).chave; else abrir(quadro);
        }
    };
    let inicio = null;
    rpPages.addEventListener('pointerdown', (e) => { inicio = [e.clientX, e.clientY]; });
    rpPages.addEventListener('click', (e) => {
        if (inicio && Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) > 6) return;   // arrastar a página não abre o ajuste
        tocar(e.target.closest('.rp-ajustavel'));
    });
    rpPages.addEventListener('keydown', (e) => {
        if (!aberto && (e.key === 'Enter' || e.key === ' ') && e.target.matches('.rp-ajustavel')) { e.preventDefault(); tocar(e.target); }
    });
    document.addEventListener('keydown', (e) => {
        if (!aberto || aberto.salvando || !(aberto.quadro.contains(e.target) || aberto.barra.contains(e.target) || e.target === document.body)) return;
        const seta = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (e.key === 'Escape') cancelar();
        else if (seta) { aberto.mudou = true; aberto.automatico = false; aberto.mapa.mover(seta[0] * PASSO_SETA, seta[1] * PASSO_SETA); }
        else return;
        e.preventDefault();
    });
    // o relatório vai ser refeito por outra opção: o ajuste em andamento é guardado e o mapa reabre depois
    bus.on('refresh', () => { if (aberto && !aberto.salvando) { reabrir = aberto.dados.chave; guardar(); } });
    bus.on('report-rendered', () => {
        if (aberto) fechar();
        const quadro = reabrir != null && [...rpPages.querySelectorAll('.rp-ajustavel')].find(q => mapas.get(q).chave === reabrir);
        reabrir = null;
        if (quadro) abrir(quadro);
    });
    rpPrint.addEventListener('click', () => { if (aberto && !aberto.salvando) salvar(); });
}

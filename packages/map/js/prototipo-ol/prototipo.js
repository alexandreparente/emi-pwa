import { Attribution, Collection, DoubleClickZoom, Draw, Map as Mapa, Modify, ScaleLine, Select, Snap, TileLayer, VectorLayer, VectorSource, View, XYZ, click, interacoesPadrao } from '../../vendor/ol/ol.min.js';
import { readVectorFile } from '#nucleo/vector/readers.js';
import { carregarGeopackage } from '#plataforma/catalogos/geopackage.js';
import { byId } from '#interface/componentes/dom.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { carregarProvedores } from '../catalogos/provedores.js';
import { camadaDaLeitura } from '../nucleo/camadas-regras.js';
import { criarHistorico } from '../nucleo/edicao/historico.js';
import { validarPoligono } from '../nucleo/edicao/validar.js';
import { ehMultipla, medir, partesDe, tipoDaGeometria } from '../nucleo/geo/feicoes.js';
import { textoArea, textoDistancia } from '../nucleo/geo/textos.js';
import { ESTILO_ALCA, ESTILO_CAMADA, ESTILO_EXCLUIR, ESTILO_SELECAO, ESTILO_TRACADO } from './estilos.js';
import { EXEMPLO } from './exemplo.js';
import { erroAoFechar, feicaoDe, geometriaDe, lerFeicoes, lerGeometria, meiosDe, tracadoCruza, verticesDe } from './prototipo-geometria.js';

/**
 * Protótipo de avaliação (branch test-openLayers): mapa base, uma camada vetorial e a edição de polígonos e multipolígonos só com o
 * OpenLayers, sem Leaflet nem Terra Draw. Página à parte (prototipo-ol.html): não lê nem grava as camadas do EMIMap.
 * Ferramentas: selecionar (mover vértice; inserir pelo ponto do meio), desenhar polígono, acrescentar parte à feição selecionada (vira
 * multipolígono), excluir vértice, excluir feição, desfazer e refazer (no meio de um traçado, Desfazer tira o último vértice).
 * O multipolígono é editado inteiro, pela mesma interação do polígono. Do OpenLayers: mapa, seleção, desenho, edição e aderência;
 * próprios: histórico, recusa de borda cruzada (JSTS), pontos do meio e a ligação com os botões.
 */
/** Distância (px) do toque a um vértice, a um ponto do meio ou ao ponto de aderência */
const ALCANCE = 20;

const feicoes = new Collection();
const fonte = new VectorSource({ features: feicoes });
const camada = new VectorLayer({ source: fonte, style: ESTILO_CAMADA });
const base = new TileLayer();
export const mapa = new Mapa({
    target: 'mapa',
    layers: [base, camada],
    controls: [new Attribution({ collapsible: false }), new ScaleLine()],
    interactions: interacoesPadrao({ altShiftDragRotate: false, pinchRotate: false }),
    view: new View({ center: [0, 0], zoom: 2, maxZoom: 22, enableRotation: false }),
});

let ferramenta = 'selecionar', historico = criarHistorico([]), pontos = [];
const pertoDe = (lista, pixel) => lista.some(c => { const p = mapa.getPixelFromCoordinate(c); return p && Math.hypot(p[0] - pixel[0], p[1] - pixel[1]) <= ALCANCE; });

// --- interações do OpenLayers, na ordem em que entram no mapa: a última recebe o evento primeiro (a aderência, antes das outras)
const selecao = new Select({
    layers: [camada], hitTolerance: 6,
    style: () => (ferramenta === 'vertice' ? ESTILO_EXCLUIR : ESTILO_SELECAO),
    // o toque numa alça, que passa um pouco da borda, não troca a seleção
    condition: (e) => click(e) && !(atual() && pertoDe([...verticesDe(atual().getGeometry()), ...meiosDe(atual().getGeometry())], e.pixel)),
});
const selecionadas = selecao.getFeatures();
const atual = () => selecionadas.item(0) || null;
const edicao = new Modify({
    features: selecionadas, pixelTolerance: ALCANCE, style: ESTILO_ALCA,
    condition: () => ferramenta === 'selecionar',
    deleteCondition: () => false,
    // só o ponto do meio insere: arrastar o mapa com o dedo sobre a borda não cria vértice
    insertVertexCondition: (e) => ferramenta === 'selecionar' && !!atual() && pertoDe(meiosDe(atual().getGeometry()), e.pixel),
});
const desenho = new Draw({ type: 'Polygon', style: ESTILO_TRACADO, snapTolerance: ALCANCE, stopClick: true, finishCondition: () => podeFechar() });
const aderencia = new Snap({ source: fonte, pixelTolerance: ALCANCE });
[selecao, edicao, desenho, aderencia].forEach(i => mapa.addInteraction(i));

// --- desenho
const erro = (texto) => showToast(texto, 'erro');
function podeFechar() {
    const e = erroAoFechar(pontos);
    if (e) erro(`O polígono não fecha: ${e.motivo}.`);
    return !e;
}
desenho.on('drawstart', ({ feature }) => {
    pontos = [];
    feature.getGeometry().on('change', ({ target }) => {
        const marcados = target.getCoordinates()[0].slice(0, -2);   // sem o ponto sob o dedo nem o do fechamento
        const novo = marcados.length > pontos.length;
        pontos = marcados;
        if (novo && tracadoCruza(marcados)) {
            erro('Vértice recusado: as bordas do polígono se cruzariam.');
            queueMicrotask(() => desenho.removeLastPoint());
        }
        botoes();
    });
    queueMicrotask(botoes);
});
desenho.on('drawabort', () => { pontos = []; botoes(); });
desenho.on('drawend', ({ feature }) => {
    pontos = [];
    const alvo = ferramenta === 'parte' && atual();
    if (alvo) {
        const g = geometriaDe(alvo), nova = { type: 'MultiPolygon', coordinates: [...partesDe(g).map(p => p.coordinates), geometriaDe(feature).coordinates] };
        const e = validarPoligono(nova);
        if (e) erro(`Parte recusada: ${e.motivo}.`);
        else alvo.setGeometry(lerGeometria(nova));
    } else {
        feature.set('nome', `Polígono ${feicoes.getLength() + 1}`);
        feicoes.push(feature);
        selecionar(feature);
    }
    registrar();
    setTimeout(() => usar('selecionar'), 0);   // depois do OpenLayers terminar o traçado
});

// --- edição: a mudança que deixa o polígono inválido é desfeita
let antes = null;
edicao.on('modifystart', () => { antes = atual() && { feicao: atual(), geometria: atual().getGeometry().clone() }; });
edicao.on('modifyend', () => {
    const e = antes && validarPoligono(geometriaDe(antes.feicao));
    if (e) { antes.feicao.setGeometry(antes.geometria); erro(`Mudança desfeita: ${e.motivo}.`); }
    antes = null;
    registrar();
});
mapa.on('click', (e) => {
    if (ferramenta !== 'vertice' || !atual()) return;
    const total = verticesDe(atual().getGeometry()).length;
    if (!pertoDe(verticesDe(atual().getGeometry()), e.pixel)) { showToast('Toque sobre um dos vértices marcados.', 'aviso'); return; }
    edicao.removePoint(e.coordinate);
    if (verticesDe(atual().getGeometry()).length === total) erro('Vértice mantido: sem ele, a parte teria menos de 3 vértices ou ficaria inválida.');
});
selecao.on('select', botoes);

// --- feições, histórico e botões
export const lista = () => feicoes.getArray().map(feicaoDe);
function registrar() { historico.registrar(lista()); botoes(); }
function selecionar(f) { selecionadas.clear(); if (f) selecionadas.push(f); botoes(); }
function por(features) { selecionadas.clear(); feicoes.clear(); feicoes.extend(lerFeicoes(features)); }
function restaurar(features) {
    if (!features) return;
    const i = feicoes.getArray().indexOf(atual());
    por(features);
    selecionar(i >= 0 ? feicoes.item(i) : null);
    if (!atual()) usar('selecionar');
}
function abrir(features) { por(features); historico = criarHistorico(lista()); usar('selecionar'); enquadrar(); }
function enquadrar() { if (feicoes.getLength()) mapa.getView().fit(fonte.getExtent(), { padding: [72, 24, 96, 24], maxZoom: 18 }); }

function usar(nome) {
    ferramenta = nome;
    if (nome === 'poligono') selecionadas.clear();
    desenho.abortDrawing();
    desenho.setActive(nome === 'poligono' || nome === 'parte');
    selecao.setActive(nome === 'selecionar');
    // dois toques seguidos em vértices diferentes contam como toque duplo no OpenLayers: só com Selecionar eles aproximam o mapa
    mapa.getInteractions().forEach(i => { if (i instanceof DoubleClickZoom) i.setActive(nome === 'selecionar'); });
    if (atual()) atual().changed();   // o estilo da selecionada depende da ferramenta
    botoes();
}

function situacao() {
    if (pontos.length) return `Traçando: ${pontos.length} ${pontos.length === 1 ? 'vértice' : 'vértices'}`;
    if (ferramenta === 'poligono' || ferramenta === 'parte') return `Toque no mapa para marcar os vértices ${ferramenta === 'parte' ? 'da nova parte' : 'do polígono'}`;
    if (!atual()) return `${feicoes.getLength()} ${feicoes.getLength() === 1 ? 'feição' : 'feições'}. Toque numa delas para editar`;
    const g = geometriaDe(atual()), m = tipoDaGeometria(g.type) && medir(g);
    const medida = m && { poligono: () => textoArea(m.areaM2, 'ha', false), linha: () => textoDistancia(m.comprimentoM), ponto: () => '' }[m.tipo]();
    return [atual().get('nome') || 'Sem nome', ehMultipla(g) && `${g.coordinates.length} partes`, `${verticesDe(atual().getGeometry()).length} vértices`, medida].filter(Boolean).join(' · ');
}

function botoes() {
    const poligono = !!atual() && /Polygon$/.test(atual().getGeometry().getType());
    document.querySelectorAll('[data-ferramenta]').forEach(b => {
        const usando = b.dataset.ferramenta === ferramenta;
        b.classList.toggle('ativa', usando);
        b.setAttribute('aria-pressed', String(usando));
    });
    byId('ol-parte').disabled = !poligono;
    byId('ol-vertice').disabled = !atual() || !verticesDe(atual().getGeometry()).length;
    byId('ol-excluir').disabled = !atual();
    byId('ol-desfazer').disabled = !pontos.length && !historico.podeDesfazer();
    byId('ol-refazer').disabled = pontos.length > 0 || !historico.podeRefazer();
    byId('ol-concluir').hidden = pontos.length < 3;
    byId('ol-situacao').textContent = situacao();
}

// --- botões da página
document.querySelectorAll('[data-ferramenta]').forEach(b => b.addEventListener('click', () => usar(b.dataset.ferramenta === ferramenta ? 'selecionar' : b.dataset.ferramenta)));
byId('ol-concluir').addEventListener('click', () => { if (podeFechar()) desenho.finishDrawing(); });
byId('ol-desfazer').addEventListener('click', () => { if (pontos.length) desenho.removeLastPoint(); else restaurar(historico.desfazer()); });
byId('ol-refazer').addEventListener('click', () => restaurar(historico.refazer()));
byId('ol-excluir').addEventListener('click', () => { feicoes.remove(atual()); selecionadas.clear(); usar('selecionar'); registrar(); });
byId('ol-aderencia').addEventListener('click', ({ currentTarget: b }) => {
    aderencia.setActive(!aderencia.getActive());
    b.classList.toggle('ativa', aderencia.getActive());
    b.setAttribute('aria-pressed', String(aderencia.getActive()));
});
const zoom = (d) => mapa.getView().animate({ zoom: mapa.getView().getZoom() + d, duration: 200 });
byId('ol-mais').addEventListener('click', () => zoom(1));
byId('ol-menos').addEventListener('click', () => zoom(-1));
byId('ol-enquadrar').addEventListener('click', enquadrar);
byId('ol-abrir').addEventListener('click', () => byId('ol-arquivo').click());
byId('ol-arquivo').addEventListener('change', async ({ target }) => {
    const [arquivo] = target.files;
    target.value = '';
    if (!arquivo) return;
    try { abrir(camadaDaLeitura((await readVectorFile(arquivo, carregarGeopackage)).features).feicoes); } catch (e) { erro(`"${arquivo.name}": ${e.message}`); }
});

abrir(EXEMPLO);
const { providers, defaultId } = await carregarProvedores(erro), p = providers.find(x => x.id === defaultId) || providers[0];
if (p) base.setSource(new XYZ({ url: p.template.replace('{s}', '{a-c}'), attributions: p.creditText, maxZoom: 19, crossOrigin: 'anonymous' }));
document.documentElement.dataset.pronto = 'sim';

import { Collection, Draw, Modify, MultiPoint, Snap, VectorLayer, VectorSource, primaryAction } from '../../vendor/ol/ol.min.js';
import { linha } from '../nucleo/edicao/jsts.js';
import { validarPoligono } from '../nucleo/edicao/validar.js';
import { aderenciaGps } from './aderencia-gps.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * O desenho da edição, com as interações do OpenLayers: traçar polígono, linha, ponto e a linha de corte (Draw), mover, inserir e
 * tirar vértices da feição selecionada, simples ou múltipla (Modify), e a aderência (Snap). Não sabe de camadas, histórico nem
 * botões, que são de edicao-camada.js. Próprio, porque o OpenLayers não tem: os pontos do meio dos lados (só neles o arrasto insere
 * vértice, para arrastar o mapa sobre uma borda não mudar a feição) e a recusa da borda que cruza outra (JSTS).
 *   const d = criarDesenho(mapa, { aoTracar(geometria), aoCortar(geometria), aoTocar(pixel), aoEditar(), aoRecusar(), estiloInerte() })
 *   d.feicoes                 Collection das feições do desenho (do mapa), na ordem da camada
 *   d.usar(ferramenta)        'poligono', 'linha', 'ponto', 'dividir', 'selecionar', 'vertice' ou outra (nenhuma interação)
 *   d.selecionar(f | null), d.selecionada()
 *   d.destacar(f | null)      a escolhida de Dividir, Mesclar...: ela em destaque e as demais em cinza
 *   d.inerte(sim)             no estilo da camada, como as demais
 *   d.sob(pixel, filtro)      a feição sob o ponto da tela;  d.alca(pixel) → 'vertice', 'meio' ou null (na selecionada)
 *   d.parteSob(pixel)         índice da parte da escolhida (múltipla) sob o ponto da tela, ou -1
 *   d.tirarVertice(pixel)     → 'longe' (nenhum vértice ali), 'minimo', ou a geometria do mapa de antes (para voltar atrás)
 *   d.redesenhar()            as cores ou a aderência das preferências mudaram
 */
const BRANCO = '#ffffff', CINZA = '#9e9e9e', VERMELHO = '#e52207';
/** Distância (px) do toque a um vértice ou ponto do meio da selecionada: menor que a de aderência, para um lado curto não ficar todo sob
 *  os vértices */
const ALCANCE_ALCA = 20;
/** Distância (px) do toque a uma linha ou ponto que ainda o escolhe; e ao vértice, em Excluir vértice */
const ALCANCE_FEICAO = 14, ALCANCE_VERTICE = 24;
/** Erros do JSTS (validar.js) que são borda cruzada: 5, autointerseção; 6, anel que cruza a si mesmo */
const CRUZA = [5, 6];

/** Sequências de vértices da geometria do mapa: [{ pontos, fechado }]; no anel, sem o ponto repetido do fechamento */
function trechos(g) {
    const c = g.getCoordinates(), anel = (a) => ({ pontos: a.slice(0, -1), fechado: true }), aberta = (pontos) => ({ pontos, fechado: false });
    return { Polygon: () => c.map(anel), MultiPolygon: () => c.flat(1).map(anel), LineString: () => [aberta(c)], MultiLineString: () => c.map(aberta) }[g.getType()]?.() || [];
}
const verticesDe = (g) => trechos(g).flatMap(t => t.pontos);
const meiosDe = (g) => trechos(g).flatMap(({ pontos, fechado }) => pontos.flatMap((p, i) => {
    const q = pontos[i + 1] || (fechado ? pontos[0] : null);
    return q ? [[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]] : [];
}));

/** Os vértices ficam, em média, a mais de ESPACO_VERTICE px uns dos outros? (pela caixa da geometria: longe, milhares de círculos
 *  sobrepostos só escondem a feição e deixam o mapa lento) */
const ESPACO_VERTICE = 8;
function cabemVertices(g, resolucao) {
    const [o, s, l, n] = g.getExtent();
    return 2 * (l - o + n - s) / resolucao >= ESPACO_VERTICE * g.getFlatCoordinates().length / g.getStride();
}

export function criarDesenho(mapa, { aoTracar, aoCortar, aoTocar, aoEditar, aoRecusar, estiloInerte }) {
    const { ol } = mapa, pref = () => state.preferencias.desenho;
    const feicoes = new Collection(), selecionadas = new Collection(), atraem = new Collection();
    let ferramenta = 'pan', alvo = null, inerte = false, traco = null, marcados = 0, terminou = false, escolhida = null;
    const selecionada = () => escolhida;
    const graus = (pontos) => mapa.escrever(new MultiPoint(pontos)).coordinates;

    // --- estilos (guardados pelas opções: a função de estilo roda a cada quadro)
    const guardados = new Map();
    const estilo = (o) => { const k = JSON.stringify(o); if (!guardados.has(k)) guardados.set(k, mapa.estilo(o)); return guardados.get(k); };
    function pontos(lista, o) { const e = estilo(o).clone(); e.setGeometry(new MultiPoint(lista)); e.setZIndex(2); return e; }
    const alca = (radius, fillColor, borda) => ({ color: fillColor, borda, weight: 2, radius });
    function estiloDaFeicao(f, resolucao) {
        if (inerte) return estilo(estiloInerte());
        const g = f.getGeometry(), tipo = g.getType(), ehLinha = /Line/.test(tipo), ehPonto = /Point/.test(tipo), sel = f === selecionada(), destaque = sel || f === alvo;
        const cor = destaque ? pref().corSelecao : alvo ? CINZA : pref().cor;
        const base = estilo({ color: cor, weight: ehPonto ? 2 : (destaque ? 3 : 2) + (ehLinha ? 1 : 0), fillOpacity: destaque ? 0.2 : alvo ? 0.08 : 0.25, radius: 7, borda: ehPonto ? BRANCO : cor });
        if (ferramenta === 'vertice' && f === alvo) return [base, pontos(verticesDe(g), alca(7, BRANCO, VERMELHO))];
        // nas simples, os vértices à vista em toda a camada em edição, se há espaço para eles
        if (!sel || ferramenta !== 'selecionar') return (tipo === 'Polygon' || tipo === 'LineString') && cabemVertices(g, resolucao) ? [base, pontos(verticesDe(g), alca(4, BRANCO, pref().cor))] : base;
        return [base, pontos(meiosDe(g), alca(4, pref().corSelecao, BRANCO)), pontos(verticesDe(g), alca(6, BRANCO, pref().corSelecao))];
    }
    const camada = new VectorLayer({ source: new VectorSource({ features: feicoes }), style: estiloDaFeicao, zIndex: 600, properties: { nome: 'desenho' }, updateWhileInteracting: true, updateWhileAnimating: true });
    ol.addLayer(camada);
    /** O traçado em andamento: a forma e um círculo em cada vértice marcado */
    const estiloDoTraco = (corte) => (f) => {
        const g = f.getGeometry();
        if (g.getType() === 'Point') return estilo(alca(4, BRANCO, corte ? VERMELHO : pref().cor));
        const forma = corte ? estilo({ color: VERMELHO, weight: 3, dashArray: '8 6', fillOpacity: null }) : estilo({ color: pref().cor, weight: 2, fillOpacity: 0.25 });
        return f === traco ? [forma, pontos(pontosDoTraco(), alca(4, BRANCO, corte ? VERMELHO : pref().cor))] : forma;
    };

    // --- traçar
    /** Vértices já marcados (sem o ponto sob o cursor nem o do fechamento), no sistema do mapa */
    function pontosDoTraco() {
        const g = traco && traco.getGeometry();
        return !g ? [] : g.getType() === 'Polygon' ? g.getCoordinates()[0].slice(0, -2) : g.getCoordinates().slice(0, -1);
    }
    const cruza = (ps) => ps.length > 3 && !linha({ type: 'LineString', coordinates: graus(ps) }).isSimple();
    const cruzaAoFechar = () => { const ps = graus(pontosDoTraco()), e = ps.length > 2 && validarPoligono({ type: 'Polygon', coordinates: [[...ps, ps[0]]] }); return !!e && CRUZA.includes(e.tipo); };
    function criarTraco(type, { corte = false } = {}) {
        const d = new Draw({ type, style: estiloDoTraco(corte), snapTolerance: pref().distancia, stopClick: true, condition: primaryAction, freehandCondition: () => false,
            finishCondition: () => { if (type !== 'Polygon' || !cruzaAoFechar()) return true; aoRecusar(); return false; } });
        d.on('drawstart', ({ feature }) => {
            traco = feature; marcados = type === 'Point' ? 0 : 1;
            if (type === 'Point') return;
            feature.getGeometry().on('change', () => {
                const ps = pontosDoTraco(), novo = ps.length > marcados;
                marcados = ps.length;
                if (type === 'Polygon' && novo && cruza(ps)) { queueMicrotask(() => d.removeLastPoint()); aoRecusar(); return; }
                if (novo) atualizarTraco();
            });
            atualizarTraco();
        });
        const fim = () => { traco = null; atualizarTraco(); };
        d.on('drawabort', fim);
        d.on('drawend', ({ feature }) => {
            terminou = true;   // o toque que termina o traçado não vale também para a ferramenta que vem depois dele
            setTimeout(() => { terminou = false; }, 0);
            const g = mapa.escrever(feature.getGeometry()); fim();
            (corte ? aoCortar : aoTracar)(g);
        });
        d.setActive(false);
        ol.addInteraction(d);
        return d;
    }

    // --- editar a selecionada
    const pertoDe = (lista, pixel, alcance) => lista.map(c => { const p = ol.getPixelFromCoordinate(c); return { c, d: p ? Math.hypot(p[0] - pixel[0], p[1] - pixel[1]) : Infinity }; })
        .filter(x => x.d <= alcance).sort((a, b) => a.d - b.d)[0];
    const naAlca = (pixel) => {
        const g = ferramenta === 'selecionar' && !inerte && selecionada() && selecionada().getGeometry();
        return !g ? null : g.getType() === 'Point' ? (pertoDe([g.getCoordinates()], pixel, ALCANCE_FEICAO) ? 'vertice' : null) : pertoDe(verticesDe(g), pixel, ALCANCE_ALCA) ? 'vertice' : pertoDe(meiosDe(g), pixel, ALCANCE_ALCA) ? 'meio' : null;
    };
    const editar = new Modify({ features: selecionadas, pixelTolerance: ALCANCE_ALCA, style: (f) => (naAlca(ol.getPixelFromCoordinate(f.getGeometry().getCoordinates())) && estilo(alca(7, pref().corSelecao, BRANCO))) || undefined, deleteCondition: () => false,
        condition: (e) => primaryAction(e) && !!naAlca(e.pixel), insertVertexCondition: (e) => naAlca(e.pixel) === 'meio' });
    let antes = null, tirando = false;
    editar.on('modifystart', () => { antes = selecionada() && selecionada().getGeometry().clone(); });
    editar.on('modifyend', () => {
        if (tirando) return;
        const f = selecionada(), g = f && mapa.escrever(f.getGeometry());
        // cada parte por si: partes do multipolígono que se sobrepõem são conferidas ao sair da seleção e ao salvar
        const partes = !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
        const erro = partes.map(coordinates => validarPoligono({ type: 'Polygon', coordinates })).find(e => e && CRUZA.includes(e.tipo));
        if (erro) { f.setGeometry(antes); aoRecusar(); return; }
        aoEditar();
    });
    ol.addInteraction(editar);

    const TRACOS = { poligono: criarTraco('Polygon'), linha: criarTraco('LineString'), ponto: criarTraco('Point'), dividir: criarTraco('LineString', { corte: true }) };
    const tracando = () => TRACOS[ferramenta] || null;

    // --- aderência: às outras feições, aos vértices já traçados e à posição do GPS; a última interação recebe o evento antes das outras
    const pontosTracados = mapa.ler({ type: 'Point', coordinates: [0, 0] });
    ol.addInteraction(new Snap({ features: atraem, pixelTolerance: pref().distancia }));
    const conferirGps = aderenciaGps(mapa, atraem);
    ol.on(['pointermove', 'pointerdown', 'pointerdrag', 'pointerup'], () => { if (tracando() || selecionada()) conferirGps(); });
    function por(f, sim) { const esta = f.get('atrai') === true; if (sim === esta) return; f.set('atrai', sim, true); if (sim) atraem.push(f); else atraem.remove(f); }
    /** Atraem as feições do desenho, menos a selecionada (o vértice arrastado aderiria ao lugar de onde saiu) e a múltipla que se
     *  divide (o corte começaria em cima dela, sem a atravessar) */
    const atualizarAderencia = (f) => por(f, pref().aderencia && !inerte && !(f === selecionada() && ferramenta === 'selecionar')
        && !(f === alvo && ferramenta === 'dividir' && f.getGeometry().getType().startsWith('Multi')));
    function atualizarTraco() {
        const ps = pref().aderencia ? pontosDoTraco() : [];
        if (ps.length) pontosTracados.setGeometry(new MultiPoint(ps));
        por(pontosTracados, ps.length > 0);
    }
    feicoes.on('add', ({ element }) => atualizarAderencia(element));
    feicoes.on('remove', ({ element }) => por(element, false));

    /** Feição do desenho sob o ponto da tela: o polígono, só com o ponto dentro; a linha e o ponto, com folga */
    function sob(pixel, filtro = () => true) {
        const c = ol.getCoordinateFromPixel(pixel), vale = (f) => filtro(f) && (!/Polygon/.test(f.getGeometry().getType()) || f.getGeometry().intersectsCoordinate(c));
        return ol.forEachFeatureAtPixel(pixel, f => (vale(f) ? f : undefined), { layerFilter: l => l === camada, hitTolerance: ALCANCE_FEICAO });
    }
    mapa.ao('toque', ({ pixel }) => { if (!tracando() && !terminou) aoTocar(pixel); });
    // o cursor diz o que o toque faz ali: mover o vértice, inserir no ponto do meio ou escolher a feição
    ol.on('pointermove', (e) => {
        if (e.dragging || !state.editando || inerte || ferramenta !== 'selecionar') return;
        const a = naAlca(e.pixel);
        mapa.elemento.style.cursor = a === 'vertice' ? 'move' : a === 'meio' ? 'crosshair' : sob(e.pixel) ? 'pointer' : '';
    });

    const redesenhar = () => { feicoes.forEach(atualizarAderencia); atualizarTraco(); camada.changed(); };
    document.addEventListener('keydown', (e) => {
        if (!tracando() || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (e.key === 'Escape') tracando().abortDrawing();
        if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && traco && !(ferramenta === 'poligono' && cruzaAoFechar())) tracando().finishDrawing();
    });

    return {
        feicoes, selecionada, redesenhar, alca: naAlca,
        usar(nome) {
            if (tracando()) { tracando().abortDrawing(); tracando().setActive(false); }
            ferramenta = nome;
            if (tracando()) tracando().setActive(true);
            editar.setActive(nome === 'selecionar' || nome === 'vertice');
            mapa.duploToqueAproxima(!tracando() && nome !== 'vertice');
            mapa.elemento.style.cursor = tracando() ? 'crosshair' : '';
            redesenhar();
        },
        // o multiponto selecionado não se edita: só muda de cor
        selecionar(f) { escolhida = f; selecionadas.clear(); if (f && f.getGeometry().getType() !== 'MultiPoint') selecionadas.push(f); redesenhar(); },
        destacar(f) { alvo = f; camada.changed(); },
        inerte(sim) { inerte = sim; redesenhar(); },
        sob,
        parteSob(pixel) {
            const g = alvo.getGeometry(), tipo = g.getType();
            if (tipo === 'MultiPolygon') { const c = ol.getCoordinateFromPixel(pixel); return g.getPolygons().findIndex(p => p.intersectsCoordinate(c)); }
            const partes = tipo === 'MultiPoint' ? g.getPoints() : g.getLineStrings(), alcance = tipo === 'MultiPoint' ? ALCANCE_VERTICE : ALCANCE_FEICAO;
            const c = ol.getCoordinateFromPixel(pixel), perto = partes.map((p, i) => ({ i, ...pertoDe([p.getClosestPoint(c)], pixel, alcance) })).filter(x => x.c);
            return perto.length ? perto.sort((a, b) => a.d - b.d)[0].i : -1;
        },
        tirarVertice(pixel) {
            const g = alvo.getGeometry(), perto = pertoDe(verticesDe(g), pixel, ALCANCE_VERTICE), total = verticesDe(g).length, copia = g.clone();
            if (!perto) return 'longe';
            tirando = true;
            selecionadas.clear();
            selecionadas.push(alvo);
            try { editar.removePoint(perto.c); } finally { selecionadas.clear(); tirando = false; }
            return verticesDe(alvo.getGeometry()).length === total ? 'minimo' : copia;
        },
    };
}

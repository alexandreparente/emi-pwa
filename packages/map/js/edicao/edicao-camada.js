import { dividirFeicao } from '../nucleo/edicao/dividir.js';
import { separarParte } from '../nucleo/edicao/separar.js';
import { unirLinhas, unirPoligonos } from '../nucleo/edicao/unir.js';
import { separarSobrepostas } from '../nucleo/edicao/sobrepostas.js';
import { contemPonto } from '../nucleo/edicao/jsts.js';
import { criarHistorico } from '../nucleo/edicao/historico.js';
import { criterioDe } from '../nucleo/filtro-regras.js';
import { arredondarGeometria } from '../nucleo/edicao/arredondar.js';
import { validarPoligono } from '../nucleo/edicao/validar.js';
import { aceita, opcoesLeaflet, propriedadesDe } from '../nucleo/camadas-regras.js';
import { ehMultipla, medir, partesDe, tipoDaGeometria } from '../nucleo/geo/feicoes.js';
import { textoArea, textoDistancia } from '../nucleo/geo/textos.js';
import { byId } from '#interface/componentes/dom.js';
import { perguntar } from '#interface/componentes/govbr-ds-mod/pergunta/pergunta.js';
import { aderenciaGps } from './aderencia-gps.js';
import { NAVEGACAO, bus, camadaEditavel, camadaPorId, camadaVetorial, definirFerramenta, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Edição de uma camada: o botão Editar da caixa de ferramentas (ou bus 'pedir-edicao') põe as feições da camada selecionada na lista no desenho (Terra Draw, globais
 * terraDraw e terraDrawLeafletAdapter, sobre o Leaflet) e liga a caixa de ferramentas; sem camada em edição o desenho fica
 * vazio e as ferramentas de edição ficam ocultas (só aparecem com a camada em edição). Ferramentas: selecionar e editar vértices (mover; inserir pelo ponto do meio), desenhar
 * polígono, linha ou ponto (só o tipo da camada), dividir (nucleo/edicao/dividir.js; linha tracejada), ativo com um
 * polígono ou uma linha selecionados, simples ou múltiplos (só as partes atravessadas se dividem; a original fica com o
 * maior pedaço de cada uma e com as partes intactas, e os outros pedaços viram feições com os atributos copiados), unir (unir.js), ativo
 * com um polígono ou uma linha selecionados (vizinhos viram uma feição simples; separados, um multipolígono ou uma
 * multilinha), separar (separar.js), ativo com uma feição múltipla selecionada (a parte tocada vira uma feição com os
 * mesmos atributos; a original fica com as outras, simples se sobrou uma), separar sobrepostas (sobrepostas.js), ativo com um
 * polígono selecionado (ele e o tocado viram a parte só de cada um e a comum, sem atributos), excluir vértice (com um polígono ou uma linha selecionados: os vértices aparecem marcados e
 * cada toque apaga o mais perto; recusa se faltarem vértices ou se o polígono ficar inválido, JSTS), excluir, desfazer e
 * refazer (historico.js), Colar feição (a geometria copiada pelo menu de contexto, state.feicaoCopiada, entra como feição nova,
 * sem atributos, e fica selecionada; inativo sem cópia; recusado, com aviso, se a camada não aceita o tipo) e Salvar, que devolve as feições à camada (bus 'salvar-camada'). Terminar a edição com mudanças
 * não salvas pergunta se deve salvar. As feições do desenho ficam em state.rascunho (bus 'rascunho').
 * Com o filtro da camada ligado (nucleo/filtro-regras.js), só as feições que passam nele vão para o desenho; as outras ficam
 * guardadas e voltam à camada, no lugar, ao salvar. A feição nova ou mudada que não passa fica no desenho até salvar; ao
 * salvar, sai dele (o app avisa).
 * Ao traçar polígono ou linha, cada vértice aparece como um círculo com borda (showCoordinatePoints do Terra Draw); no
 * polígono, o vértice que faria as bordas se cruzarem é recusado (ValidateNotSelfIntersecting, também ao arrastar vértices),
 * com um aviso. Salvar valida os polígonos novos ou mudados (nucleo/edicao/validar.js, JSTS): com algum inválido, marca o
 * ponto do erro no mapa e pergunta: Voltar a editar ou Salvar assim mesmo.
 * Feições múltiplas (MultiPolygon, MultiLineString, MultiPoint): o Terra Draw não as desenha; ficam num mapa próprio (multis),
 * desenhadas pelo Leaflet no estilo do desenho, e se selecionam, excluem, unem, dividem e separam. Selecionar um
 * multipolígono ou uma multilinha põe as partes no Terra Draw como feições simples ligadas a ela (parteDe), todas em
 * vermelho: tocar numa parte a escolhe e mostra os vértices dela, que se movem e se inserem como na feição simples (cada
 * mudança é um passo de desfazer). Ao sair da seleção, as partes voltam a formar a geometria múltipla (aviso se o JSTS a
 * achar inválida; o Salvar confere de novo). Excluir vértice também vale nas múltiplas, em qualquer parte.
 * Escuta: 'pedir-edicao' (id), 'encerrar-edicao' (sem perguntar), 'ferramenta', 'criar-feicao' (feição GeoJSON),
 * 'atributos' (id, { coluna: valor }), 'excluir-feicao' (id), 'salvar-edicao' (Salvar da
 * tabela), 'feicao-atual' (a tabela escolheu uma feição: seleciona no desenho). Avisa 'pendente' (há mudança não salva,
 * também em state.pendente) e 'feicao-atual' ({ camada, chave: id do desenho }, ao selecionar no mapa).
 * Recebe: o mapa Leaflet e notify(texto, tipo) (tipo 'dica': orientação ao escolher a ferramenta, que pode estar desligada). Devolve: nada. Avisa 'edicao' (id ou null).
 */
// COR: a cor da camada em edição, de Configurações > Desenho (preferencias.desenho.cor; laranja por padrão)
// COR_SEL: a da feição selecionada (preferencias.desenho.corSelecao; vermelho por padrão); VERMELHO: erros e vértices a excluir
const COR = () => state.preferencias.desenho.cor, COR_SEL = () => state.preferencias.desenho.corSelecao, VERMELHO = '#e52207', COR_CORTE = '#e52207', BRANCO = '#ffffff', CINZA = '#9e9e9e';
const MODO = { selecionar: 'select', poligono: 'polygon', linha: 'linestring', ponto: 'point', dividir: 'corte', unir: 'static', separar: 'static', sobrepostas: 'static', vertice: 'static', pan: 'static' };
const MODO_DA_GEOMETRIA = { Polygon: 'polygon', LineString: 'linestring', Point: 'point' };
/** Tipo GeoJSON → tipo da feição ('poligono', 'linha', 'ponto'), simples ou múltipla */
const tipoDe = (f) => f && tipoDaGeometria(f.geometry.type);
const GUIAS = ['selectionPoint', 'midPoint', 'closingPoint', 'snappingPoint', 'coordinatePoint', 'currentlyDrawing'];
/** Ferramenta → tipos de camada em que ela vale (as outras valem em todas) */
/** Ferramentas que só aparecem com uma camada em edição (as de desenho também, só a do tipo da camada) */
/** Botões de desenho, um por tipo de camada */
const DESENHO = ['poligono', 'linha', 'ponto'];
const SO_EM = { poligono: ['poligono', 'misto'], linha: ['linha', 'misto'], ponto: ['ponto', 'misto'], dividir: ['poligono', 'linha', 'misto'], unir: ['poligono', 'linha', 'misto'], sobrepostas: ['poligono', 'misto'], vertice: ['poligono', 'linha', 'misto'] };
/** Distância (px) do toque ao vértice, em "Excluir vértice" */
const ALCANCE_VERTICE = 24;
/** Distância (px) do toque a uma linha, em "Unir" */
const ALCANCE_LINHA = 14;
/** Geometrias com vértices que se excluem e editam */
const COM_VERTICES = ['Polygon', 'LineString', 'MultiPolygon', 'MultiLineString'];

/** Sequências de vértices de um polígono ou uma linha, simples ou múltiplos: [{ pontos (o array da própria geometria,
 *  para mudar no lugar), fechado (anel de polígono, com o ponto do fechamento repetido) }] */
function trechos(g) {
    if (g.type === 'Polygon') return g.coordinates.map(pontos => ({ pontos, fechado: true }));
    if (g.type === 'MultiPolygon') return g.coordinates.flat(1).map(pontos => ({ pontos, fechado: true }));
    if (g.type === 'LineString') return [{ pontos: g.coordinates, fechado: false }];
    if (g.type === 'MultiLineString') return g.coordinates.map(pontos => ({ pontos, fechado: false }));
    return [];
}

/** Distância (px) do ponto p ao segmento a–b (pontos da tela) */
function distSegmento(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Aderência do traçado (Configurações > Desenho, preferencias.desenho.aderencia): ao vértice já traçado da própria feição
 *  e ao vértice ou à borda das outras feições do desenho; desligada, nenhuma */
const aderencia = (sim) => (sim ? { toCoordinate: true, toFeature: { toCoordinate: true, toLine: true } } : { toCoordinate: false });
const MODOS_ADERENCIA = ['polygon', 'linestring', 'point'];
/** Dividir (modo 'corte'): a linha de corte adere também ao próprio traçado e, ligada, às feições a dividir */
const aderenciaCorte = (sim) => (sim ? { toLine: true, ...aderencia(true) } : { toLine: false, toCoordinate: false });

/** pointerDistance: a distância de toque de Configurações > Desenho (preferencias.desenho.distancia), lida ao abrir o app:
 *  o Terra Draw a passa aos comportamentos (aderência, pontos do meio...) só ao registrar os modos */
function criarDesenho(mapa, avisarCruzamento, carregando, estiloInerte, pointerDistance) {
    const { TerraDraw, TerraDrawSelectMode, TerraDrawPolygonMode, TerraDrawLineStringMode, TerraDrawPointMode, ValidateNotSelfIntersecting } = globalThis.terraDraw;
    // polígono: as bordas não podem se cruzar (ao traçar e ao arrastar vértices); o aviso só sai quando o clique é recusado.
    // As feições postas pelo próprio app (camada lida, desfazer, dividir) entram como estão: a validação do Salvar cuida delas
    const semCruzar = (f, ctx) => {
        if (f.geometry.type !== 'Polygon' || carregando()) return { valid: true };
        const r = ValidateNotSelfIntersecting(f);
        if (!r.valid && ctx && ctx.updateType !== 'provisional') avisarCruzamento();
        return r;
    };
    // círculo branco com borda em cada vértice traçado (como o ponto de fechamento)
    const pontos = { coordinatePointColor: BRANCO, coordinatePointOutlineColor: COR, coordinatePointWidth: 4, coordinatePointOutlineWidth: 2 };
    const { TerraDrawLeafletAdapter } = globalThis.terraDrawLeafletAdapter;
    // sem apagar vértice pelo botão direito: o botão direito (e o toque longo) abre o menu de contexto
    const vertices = { midpoints: { draggable: true }, draggable: true, deletable: false };   // ponto do meio: toque ou arrasto insere
    // durante Dividir e Unir, a feição escolhida fica em destaque (alvo) e as demais, acinzentadas (apagada)
    // as partes da feição múltipla selecionada (parteDe) também ficam em vermelho
    // camada em edição inerte (outra camada selecionada na lista; properties.inerte): no estilo dela, como as demais
    const ine = (f) => (f.properties.inerte ? estiloInerte() : null);
    const cor = (f) => (ine(f) ? ine(f).color : f.properties.apagada ? CINZA : f.properties.alvo || f.properties.parteDe ? COR_SEL() : COR());
    const poli = { fillColor: cor, outlineColor: cor, outlineWidth: (f) => (ine(f) ? ine(f).weight : f.properties.alvo || f.properties.parteDe ? 3 : 2),
        fillOpacity: (f) => (ine(f) ? ine(f).fillOpacity : f.properties.apagada ? 0.08 : f.properties.alvo ? 0.3 : 0.25),
        closingPointColor: BRANCO, closingPointOutlineColor: COR, snappingPointColor: COR };
    const lin = { lineStringColor: cor, lineStringWidth: (f) => (ine(f) ? ine(f).weight : f.properties.parteDe ? 4 : 3), closingPointColor: BRANCO, closingPointOutlineColor: COR, snappingPointColor: COR };
    // os estilos dos modos de desenho, devolvidos para a troca da cor (Configurações > Desenho) os reaplicar
    const estilos = { select: {
                    selectedPolygonColor: COR_SEL, selectedPolygonOutlineColor: COR_SEL, selectedPolygonFillOpacity: 0.2, selectedPolygonOutlineWidth: 3,
                    selectedLineStringColor: COR_SEL, selectedLineStringWidth: 4, selectedPointColor: COR_SEL, selectedPointOutlineColor: BRANCO,
                    selectionPointColor: BRANCO, selectionPointOutlineColor: COR_SEL, selectionPointWidth: 6,
                    midPointColor: COR_SEL, midPointOutlineColor: BRANCO, midPointWidth: 4,
                }, polygon: { ...poli, ...pontos }, linestring: { ...lin, ...pontos }, point: { pointColor: cor, pointOutlineColor: (f) => (ine(f) ? ine(f).color : BRANCO), pointWidth: (f) => (ine(f) ? ine(f).radius : 7), pointOutlineWidth: 2 } };
    // seleção: os vértices de polígonos e linhas se arrastam (com a aderência de Configurações > Desenho, em vertices.snappable,
    // que aplicarDesenho acerta); os pontos se arrastam inteiros
    const flags = {
        polygon: { feature: { draggable: false, coordinates: vertices, validation: semCruzar } },
        linestring: { feature: { draggable: false, coordinates: vertices } },
        point: { feature: { draggable: true } },
    };
    const draw = new TerraDraw({
        adapter: new TerraDrawLeafletAdapter({ lib: L, map: mapa, coordinatePrecision: 9 }),
        modes: [
            new TerraDrawSelectMode({ pointerDistance, flags,
                styles: estilos.select,
            }),
            new TerraDrawPolygonMode({ pointerDistance, styles: estilos.polygon, snapping: aderencia(true), showCoordinatePoints: true, validation: semCruzar }),
            new TerraDrawLineStringMode({ pointerDistance, styles: estilos.linestring, snapping: aderencia(true), showCoordinatePoints: true }),
            new TerraDrawPointMode({ pointerDistance, snapping: aderencia(true), styles: estilos.point }),
            new TerraDrawLineStringMode({ pointerDistance, modeName: 'corte', styles: { lineStringColor: COR_CORTE, lineStringWidth: 3, lineStringDash: [8, 6], closingPointColor: BRANCO, closingPointOutlineColor: COR_CORTE }, snapping: aderenciaCorte(true) }),
        ],
    });
    return { draw, estilos, flags, vertices };
}

/** Feição do desenho → feição da camada (a geometria e os atributos, sem as marcas do desenho) */
const paraCamada = (f) => ({ type: 'Feature', geometry: f.geometry, properties: propriedadesDe(f) });

export function iniciarEdicao(mapa, notify) {
    let ultimoAviso = 0;
    let carregando = false;   // o app está pondo feições no desenho (addFeatures), sem a validação do traçado
    const { draw, estilos: estilosDesenho, flags: flagsSelecao, vertices: verticesSelecao } = criarDesenho(mapa, () => {
        if (Date.now() - ultimoAviso < 2500) return;
        ultimoAviso = Date.now();
        notify('Vértice recusado: as bordas do polígono se cruzariam.', 'erro');
    }, () => carregando, () => opcoesLeaflet(camada() || {}), state.preferencias.desenho.distancia);
    // o Terra Draw só aceita o pointerup no próprio mapa: o toque numa feição desenhada pelo Leaflet (fora da edição ou na
    // camada selecionada com a em edição inerte) termina no caminho, e o desenho fica preso no estado de arrasto (o cursor
    // não muda sobre os vértices até o próximo toque no mapa). O pointerup de dentro do mapa é repassado ao mapa
    const elMapa = mapa.getContainer();
    elMapa.addEventListener('pointerup', (e) => { if (e.target !== elMapa && e.isPrimary) elMapa.dispatchEvent(new PointerEvent('pointerup', e)); });
    // com Selecionar, em edição, a mão de apontar sobre uma feição que se seleciona, como fora da edição (o Terra Draw só
    // muda o cursor sobre os vértices e os pontos do meio da selecionada; sem eles, deixa o cursor vazio: a mão do mapa)
    // o 'pointer' no estilo do mapa é só daqui: o Terra Draw usa os outros (mover, cruz) ou o tira
    // (no document: depois do Terra Draw, que escuta no mapa e acerta o cursor a cada movimento)
    const tirarApontar = () => { if (elMapa.style.cursor === 'pointer') elMapa.style.removeProperty('cursor'); };
    document.addEventListener('pointermove', (e) => {
        if (!e.isPrimary || e.buttons) return;
        const pode = state.editando && !inerte && state.ferramenta === 'selecionar' && draw.getMode() === 'select';
        if (!pode || !elMapa.contains(e.target)) { tirarApontar(); return; }   // fora do mapa (sobre a caixa, a pesquisa...), também
        if (elMapa.style.cursor && elMapa.style.cursor !== 'pointer') return;   // o do Terra Draw (vértice, ponto do meio)
        const sobre = draw.getFeaturesAtPointerEvent(e, { pointerDistance: ALCANCE_LINHA, ignoreCoordinatePoints: true, ignoreClosingPoints: true, ignoreSnappingPoints: true, ignoreCurrentlyDrawing: true })
            .some(f => !GUIAS.some(g => f.properties[g]))
            || [...multis.keys()].some(k => k !== explodida && geometriaSobOToque(multis.get(k).geometry, { latlng: mapa.mouseEventToLatLng(e), containerPoint: mapa.mouseEventToContainerPoint(e) }));
        if (sobre) elMapa.style.cursor = 'pointer';
        else tirarApontar();
    });
    // pontos dos erros de geometria achados ao salvar (somem na próxima mudança)
    mapa.createPane('erros-geometria').style.zIndex = '660';
    const marcasErro = L.layerGroup().addTo(mapa);
    const limparErros = () => marcasErro.clearLayers();
    draw.start();
    // aderência à posição do GPS: a função fica sempre posta; ela confere a opção e a leitura a cada movimento
    const aoGps = aderenciaGps({ alcance: state.preferencias.desenho.distancia, feicoes: () => draw.getSnapshot().filter(f => !GUIAS.some(g => f.properties[g])) });
    // Configurações > Desenho: a aderência vale na hora, também no meio de um traçado
    const coresDe = (d) => d.cor + d.corSelecao;
    let corAplicada = coresDe(state.preferencias.desenho);
    const aplicarDesenho = () => {
        const d = state.preferencias.desenho;
        MODOS_ADERENCIA.forEach(m => draw.updateModeOptions(m, { snapping: { ...aderencia(d.aderencia), toCustom: aoGps() } }));
        draw.updateModeOptions('corte', { snapping: { ...aderenciaCorte(d.aderencia), toCustom: aoGps() } });
        // ao arrastar um vértice: adere ao vértice ou à borda das outras feições do mesmo tipo
        verticesSelecao.snappable = { toCoordinate: d.aderencia, toLine: d.aderencia, toCustom: aoGps(true) };
        draw.updateModeOptions('select', { flags: flagsSelecao });
        if (coresDe(d) === corAplicada) return;
        // a cor nova: o Terra Draw redesenha ao receber os estilos (os mesmos, que leem a cor na hora) e as múltiplas também
        corAplicada = coresDe(d);
        ['select', 'polygon', 'linestring', 'point'].forEach(m => draw.updateModeOptions(m, { styles: estilosDesenho[m] }));
        desenharMultis();
    };
    aplicarDesenho();
    bus.on('preferencias', aplicarDesenho);
    draw.setMode('static');
    let selecionado = null;      // id da feição selecionada no desenho
    // camada em edição inerte: outra camada está selecionada na lista. A edição continua (desenho, mudanças não salvas e
    // histórico), mas o desenho não responde (modo static), fica no estilo da camada e as ferramentas refletem a camada
    // selecionada; voltarA: a feição que estava selecionada, que volta selecionada com a camada
    let inerte = false, voltarA = null;
    // feições múltiplas (o Terra Draw não as aceita): id → feição, desenhadas pelo Leaflet (vistaMulti) num painel logo abaixo do desenho
    const multis = new Map();
    mapa.createPane('desenho-multi').style.zIndex = '599';
    const vistaMulti = L.featureGroup().addTo(mapa);
    // ordem das feições no desenho (a da camada, e as novas no fim), para a tabela não mudar a numeração
    const ordem = new Map();
    let proximaOrdem = 0;
    const posicao = (id) => { if (!ordem.has(id)) ordem.set(id, proximaOrdem++); return ordem.get(id); };
    let alvo = null;             // feição escolhida antes de Dividir ou Unir
    let historico = criarHistorico([]);
    let salvo = '[]';            // feições da camada como estão guardadas (JSON), para saber se há mudança não salva
    // feições que o filtro da camada tira do desenho: { f (feição da camada), i (posição na camada) }; voltam no lugar ao salvar
    let ocultas = [];

    // feição múltipla com as partes no Terra Draw (vértices editáveis): o id dela, os ids das partes (na ordem da
    // geometria) e a parte selecionada no Terra Draw. 'mexendo': o app está pondo ou tirando as partes (sem tratar
    // os eventos select e deselect que isso dispara)
    let explodida = null, partes = [], parteSel = null, mexendo = false, antesDeExplodir = '';

    /** Geometria da múltipla explodida, refeita das partes como estão no desenho */
    function sincronizarExplodida() {
        const m = explodida && multis.get(explodida);
        if (!m) return;
        const cs = partes.map(p => draw.getSnapshotFeature(p)).filter(Boolean).map(f => f.geometry.coordinates);
        if (cs.length === partes.length) m.geometry = { type: m.geometry.type, coordinates: cs };
    }

    /** Feições do desenho, sem os pontos de apoio nem as partes da múltipla explodida, e as múltiplas, na ordem da camada */
    function feicoes() {
        sincronizarExplodida();
        return [...draw.getSnapshot().filter(f => MODO_DA_GEOMETRIA[f.geometry.type] === f.properties.mode && !f.properties.parteDe && !GUIAS.some(g => f.properties[g])), ...multis.values()]
            .map(f => [posicao(f.id), f]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    }
    const feicao = (id) => feicoes().find(f => f.id === id) || null;
    const textoAtual = () => JSON.stringify(feicoes().map(paraCamada));
    const alterada = () => !!state.editando && textoAtual() !== salvo;
    const camada = () => camadaPorId(state.editando);

    /** Põe feições no desenho (as múltiplas, no mapa delas); devolve os ids das aceitas, na ordem da lista */
    function adicionar(lista) {
        const simples = lista.filter(f => !ehMultipla(f.geometry));
        carregando = true;
        let r;
        try { r = simples.length ? draw.addFeatures(simples) : []; } finally { carregando = false; }
        const ruins = r.filter(x => !x.valid);
        if (ruins.length) notify('Desenho recusado: ' + (ruins[0].reason || 'geometria inválida') + '.', 'erro');
        let k = 0;
        const ids = lista.map(f => {
            if (!ehMultipla(f.geometry)) { const x = r[k++]; return x && x.valid ? x.id : null; }
            const id = f.id || (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2));
            multis.set(id, { type: 'Feature', id, geometry: f.geometry, properties: { ...f.properties } });
            return id;
        }).filter(Boolean);
        ids.forEach(posicao);
        if (lista.some(f => ehMultipla(f.geometry))) desenharMultis();
        return ids;
    }

    /** Tira feições do desenho (simples ou múltiplas) */
    function removerDoDesenho(ids) {
        if (ids.includes(explodida)) implodir();
        const td = ids.filter(id => !multis.has(id));
        ids.forEach(id => { multis.delete(id); ordem.delete(id); });
        if (td.length) draw.removeFeatures(td);
        desenharMultis();
    }

    /** Esvazia o desenho */
    function limparDesenho() {
        explodida = null; partes = []; parteSel = null;
        mexendo = true;
        try { draw.clear(); } finally { mexendo = false; }
        multis.clear();
        ordem.clear();
        desenharMultis();
    }

    /** Muda propriedades de uma feição do desenho (simples ou múltipla) */
    function mudarPropriedades(id, props) {
        const m = multis.get(id);
        if (!m) { draw.updateFeatureProperties(id, props); return; }
        m.properties = { ...m.properties, ...props };
        desenharMultis();
    }

    /** Põe as partes do multipolígono ou da multilinha no Terra Draw (vértices editáveis); devolve false se não deu */
    function explodir(id) {
        const m = multis.get(id);
        if (!m || !['MultiPolygon', 'MultiLineString'].includes(m.geometry.type)) return false;
        if (explodida === id) return true;
        implodir();
        const type = m.geometry.type.slice(5);
        const lista = m.geometry.coordinates.map(coordinates => ({ type: 'Feature', geometry: { type, coordinates }, properties: { mode: MODO_DA_GEOMETRIA[type], parteDe: id } }));
        let r;
        carregando = true; mexendo = true;
        try { r = draw.addFeatures(lista); } finally { carregando = false; mexendo = false; }
        if (r.some(x => !x.valid)) {   // o Terra Draw recusou alguma parte: a múltipla fica como estava, sem vértices editáveis
            const aceitas = r.filter(x => x.valid).map(x => x.id);
            if (aceitas.length) draw.removeFeatures(aceitas);
            return false;
        }
        explodida = id;
        partes = r.map(x => x.id);
        antesDeExplodir = JSON.stringify(m.geometry);
        desenharMultis();
        return true;
    }

    /** Recompõe a múltipla explodida com as partes do desenho e as tira do Terra Draw (aviso se ficou inválida) */
    function implodir() {
        if (!explodida) return;
        sincronizarExplodida();
        const m = multis.get(explodida), ids = partes;
        explodida = null; partes = []; parteSel = null;
        mexendo = true;
        try { draw.removeFeatures(ids.filter(p => draw.getSnapshotFeature(p))); } finally { mexendo = false; }
        desenharMultis();
        const erro = m && JSON.stringify(m.geometry) !== antesDeExplodir && validarPoligono(m.geometry);
        if (erro) notify(`O multipolígono ficou inválido (${erro.motivo}): corrija os vértices antes de salvar.`, 'erro');
    }

    /** Seleciona a múltipla: com as partes no Terra Draw, escolhe a parte i (ou a primeira); senão, só a destaca */
    function selecionarMulti(id, i = 0) {
        if (selecionado && selecionado !== id) desselecionar();
        if (explodir(id)) {
            selecionado = id;
            try { draw.selectFeature(partes[i] || partes[0]); } catch { /* fora do modo de seleção */ }
        } else {
            selecionado = id;
            desenharMultis();
        }
        botoes();
        anunciar(id);
    }

    /** Desenha as feições múltiplas no estilo do desenho: a cor da edição (laranja por padrão); a selecionada e a de Dividir ou Unir, em vermelho; as
     *  demais, durante Dividir ou Unir, em cinza. Os caminhos não recebem o toque: um caminho interativo fica com o
     *  pointerup, e o Terra Draw, que só o aceita no próprio mapa, prende o estado de arrasto (os vértices não se arrastam) */
    function desenharMultis() {
        vistaMulti.clearLayers();
        multis.forEach((f, id) => {
            if (id === explodida) return;   // as partes estão no Terra Draw
            const p = f.properties, sel = id === selecionado || p.alvo;
            const cor = p.apagada ? CINZA : sel ? COR_SEL() : COR();
            const estilo = inerte ? opcoesLeaflet(camada() || {})   // inerte: no estilo da camada, como as demais
                : { color: cor, fillColor: cor, weight: sel ? (tipoDe(f) === 'linha' ? 4 : 3) : (tipoDe(f) === 'linha' ? 3 : 2), fillOpacity: p.apagada ? 0.08 : sel ? 0.25 : 0.25 };
            L.geoJSON(f, { pane: 'desenho-multi', interactive: false, pointToLayer: (_, ll) => L.circleMarker(ll, { pane: 'desenho-multi', radius: estilo.radius || 7, interactive: false }), style: () => estilo })
                .addTo(vistaMulti);
        });
    }
    // Com Selecionar, o toque numa feição múltipla (menos a explodida, cujas partes são do Terra Draw) a seleciona, se o
    // Terra Draw não acabou de selecionar uma feição dele no mesmo toque; tocar fora tira a seleção da múltipla não explodida
    // (a explodida sai pelo deselect do Terra Draw)
    let tdSelecionou = false;
    mapa.on('click', (e) => {
        const td = tdSelecionou;
        tdSelecionou = false;
        if (td || state.ferramenta !== 'selecionar' || !state.editando || inerte) return;
        const id = [...multis.keys()].reverse().find(k => k !== explodida && geometriaSobOToque(multis.get(k).geometry, e));
        if (id) { selecionarMulti(id, Math.max(0, partesDe(multis.get(id).geometry).findIndex(p => geometriaSobOToque(p, e)))); return; }
        if (explodida || !multis.has(selecionado)) return;
        selecionado = null;
        desenharMultis();
        botoes();
        anunciar(null);
    });

    const novaFeicao = (geometry, { alvo, apagada, inerte: _i, selected, coordinatePointIds, ...properties } = {}) => ({ type: 'Feature', geometry: arredondarGeometria(geometry), properties: { nome: '', observacao: '', ...properties, mode: MODO_DA_GEOMETRIA[geometry.type] } });

    /** Destaca a feição de Dividir ou Unir e acinzenta as demais (id null: todas voltam ao normal) */
    function destacar(id) {
        feicoes().forEach(f => {
            const alvo = f.id === id, apagada = !!id && !alvo;
            if (!!f.properties.alvo !== alvo || !!f.properties.apagada !== apagada) mudarPropriedades(f.id, { alvo, apagada });
        });
    }

    // --- caixa de ferramentas
    const botoesFerramenta = [...document.querySelectorAll('.caixa-ferramentas [data-ferramenta]')].filter(b => !NAVEGACAO.includes(b.dataset.ferramenta));   // Selecionar vale fora da edição (ui/ferramentas.js)
    const bEditar = byId('ferr-editar');
    const bColar = byId('ferr-colar');
    let recolhida = false;   // ferramentas de edição recolhidas pelo grupo Ferramentas (a edição continua)
    // inerte e voltarA: ver atualizarInercia (abaixo)
    function marcarInerte(sim) {
        mexendo = true;
        try {
            // os círculos dos vértices (showCoordinatePoints) somem na camada inerte
            ['polygon', 'linestring'].forEach(m => draw.updateModeOptions(m, { showCoordinatePoints: !sim }));
            draw.getSnapshot().filter(f => !GUIAS.some(g => f.properties[g])).forEach(f => draw.updateFeatureProperties(f.id, { inerte: sim }));
        } finally { mexendo = false; }
        desenharMultis();
    }
    function atualizarInercia() {
        const agora = !!state.editando && state.selecionada !== state.editando;
        if (agora === inerte) { if (inerte) marcarInerte(true); return; }   // já inerte: o estilo da camada pode ter mudado
        if (agora) {
            voltarA = selecionado;
            desselecionar();
            anunciar(null);
            if (!NAVEGACAO.includes(state.ferramenta)) definirFerramenta('selecionar');
            inerte = true;
            draw.setMode('static');
            marcarInerte(true);
        } else {
            inerte = false;
            marcarInerte(false);
            draw.setMode(MODO[state.ferramenta] || 'static');
            const f = voltarA && feicao(voltarA);
            voltarA = null;
            if (f) selecionar(f.id);
        }
    }
    const bExcluir = byId('ferr-excluir'), bDesfazer = byId('ferr-desfazer'), bRefazer = byId('ferr-refazer'), bSalvar = byId('ferr-salvar');
    function botoes() {
        const c = inerte ? null : camada();   // inerte: os botões refletem a camada selecionada, fora da edição
        const consulta = !c && !!(camadaVetorial(state.selecionada) || {}).consulta;   // camada de consulta: o Editar fica inativo e a dica diz por quê
        bEditar.disabled = !c && !camadaEditavel(state.selecionada);
        bEditar.classList.toggle('ativa', !!c);
        bEditar.setAttribute('aria-pressed', String(!!c));
        bEditar.title = consulta ? 'Apenas consulta' : 'Editar camada';
        bEditar.toggleAttribute('data-dica-sempre', consulta);
        botoesFerramenta.forEach(b => { b.disabled = !c || (SO_EM[b.dataset.ferramenta] && !SO_EM[b.dataset.ferramenta].includes(c.tipo)); });
        // desenho: só o botão do tipo da camada em edição (na camada mista, os três); fora da edição, nenhum
        const tipo = (c || camadaVetorial(state.selecionada) || {}).tipo || 'poligono';
        DESENHO.forEach(t => { byId('ferr-' + t).hidden = tipo !== 'misto' && tipo !== t; });
        // as ferramentas de edição só aparecem com a camada em edição; o separador de um grupo todo oculto some junto
        byId('grupo-edicao').classList.toggle('aberto', !!c && !recolhida);   // o grupo anima a abertura (app.css); os separadores, ui/ferramentas.js
        // Dividir e Unir: com um polígono ou uma linha (simples ou múltiplos) selecionados; Separar: com uma feição múltipla
        // (ou enquanto a ferramenta está em uso)
        const sel = selecionado && feicao(selecionado);
        const poliLinha = sel && ['poligono', 'linha'].includes(tipoDe(sel)), multipla = sel && ehMultipla(sel.geometry);
        [['dividir', poliLinha], ['unir', poliLinha], ['separar', multipla], ['sobrepostas', sel && tipoDe(sel) === 'poligono']].forEach(([n, ok]) => { const b = byId('ferr-' + n); if (!b.disabled && !ok && state.ferramenta !== n) b.disabled = true; });
        // Excluir vértice: só com um polígono ou uma linha selecionados (ou enquanto a ferramenta está em uso)
        const comVertices = selecionado && feicao(selecionado) && COM_VERTICES.includes(feicao(selecionado).geometry.type);
        const bVertice = byId('ferr-vertice');
        if (!bVertice.disabled && !comVertices && state.ferramenta !== 'vertice') bVertice.disabled = true;
        bExcluir.disabled = !c || !selecionado;
        bColar.disabled = !c || !state.feicaoCopiada;
        bDesfazer.disabled = !c || !historico.podeDesfazer();
        bRefazer.disabled = !c || !historico.podeRefazer();
        bSalvar.disabled = !alterada();
        bSalvar.classList.toggle('pendente', !bSalvar.disabled);
        if (state.pendente !== !bSalvar.disabled) { state.pendente = !bSalvar.disabled; bus.emit('pendente', state.pendente); }
    }

    /** Feição atual (tabela e mapa): a selecionada no desenho */
    function anunciar(id) {
        const atual = id ? { camada: state.editando, chave: id } : null;
        const antes = state.feicaoAtual;
        if (!id && !(antes && antes.camada === state.editando)) return;
        if (antes && atual && antes.camada === atual.camada && antes.chave === atual.chave) return;
        state.feicaoAtual = atual;
        bus.emit('feicao-atual', atual);
    }

    /** Depois de cada mudança terminada: rascunho, histórico e botões */
    function registrar(juntar = false) {
        limparErros();
        const lista = feicoes();
        state.rascunho = lista;
        historico.registrar(lista, juntar);
        bus.emit('rascunho', lista);
        botoes();
    }

    function desselecionar() {
        if (explodida) {
            const p = parteSel;
            mexendo = true;
            try { if (p) draw.deselectFeature(p); } catch { /* já saiu */ } finally { mexendo = false; }
            implodir();
        }
        if (selecionado && multis.has(selecionado)) { selecionado = null; desenharMultis(); return; }
        if (selecionado) { try { draw.deselectFeature(selecionado); } catch { /* já saiu */ } }
        selecionado = null;
    }

    function selecionar(id) {
        if (draw.getMode() !== 'select') definirFerramenta('selecionar');
        if (multis.has(id)) { selecionarMulti(id); return; }
        try { draw.selectFeature(id); } catch { /* fora do modo de seleção */ }
    }

    function restaurar(lista) {
        if (!lista) return;
        desselecionar();
        limparDesenho();
        adicionar(lista.map(f => novaFeicao(f.geometry, f.properties)));
        if (state.ferramenta === 'vertice') definirFerramenta('selecionar');   // as feições voltaram com outros ids
        state.rascunho = feicoes();
        bus.emit('rascunho', state.rascunho);
        botoes();
    }

    // --- entrar e sair da edição
    function comecar(id) {
        const c = camadaEditavel(id);
        if (!c) return;
        state.editando = id;
        inerte = false; voltarA = null;
        limparDesenho();
        const aceitas = c.feicoes.filter(f => aceita(c.tipo, f.geometry.type));
        // com o filtro da camada ligado, só as que passam vão para o desenho; as outras ficam guardadas (ocultas)
        const passa = criterioDe(c), visiveis = aceitas.filter(passa);
        ocultas = aceitas.map((f, i) => ({ f, i })).filter(x => !passa(x.f));
        state.ocultasEdicao = ocultas.length;
        const ids = adicionar(visiveis.map(f => novaFeicao(f.geometry, f.properties)));
        // a feição escolhida na tabela (pela posição na camada) continua escolhida, agora pelo id no desenho
        const a = state.feicaoAtual, antes = a && a.camada === id && typeof a.chave === 'number' ? ids[visiveis.indexOf(c.feicoes[a.chave])] || null : null;
        if (a && a.camada === id) { state.feicaoAtual = null; bus.emit('feicao-atual', null); }
        state.rascunho = feicoes();
        salvo = textoAtual();
        historico = criarHistorico(state.rascunho);
        selecionado = null;
        bus.emit('edicao', id);
        bus.emit('rascunho', state.rascunho);
        definirFerramenta(c.tipo === 'misto' || c.feicoes.length ? 'selecionar' : c.tipo);
        if (antes) selecionar(antes);
        notify(`Editando "${c.nome}".`);
    }

    function terminar() {
        desselecionar();
        anunciar(null);
        limparErros();
        alvo = null;
        limparDesenho();
        ocultas = [];
        state.ocultasEdicao = 0;
        state.editando = null;
        inerte = false; voltarA = null;
        state.rascunho = [];
        salvo = '[]';
        historico = criarHistorico([]);
        definirFerramenta(state.ferramenta === 'selecionar' ? 'selecionar' : 'pan');   // fora da edição, só 'pan' (Selecionar desligado) e Selecionar
        bus.emit('edicao', null);
        bus.emit('rascunho', []);
    }

    /** Polígonos novos ou mudados desde o último Salvar que são inválidos: [{ f, erro }] */
    function invalidas() {
        const salvas = new Set(JSON.parse(salvo).map(f => JSON.stringify(f.geometry)));
        return feicoes().filter(f => tipoDe(f) === 'poligono' && !salvas.has(JSON.stringify(f.geometry)))
            .map(f => ({ f, erro: validarPoligono(f.geometry) })).filter(x => x.erro);
    }

    const nomeDe = (f, i) => (f.properties.nome ? `"${f.properties.nome}"` : `nº ${i + 1}`);

    /** Marca no mapa o ponto do erro de cada polígono inválido e enquadra o primeiro, se estiver fora da tela */
    function marcarErros(lista) {
        limparErros();
        lista.forEach(({ erro }) => {
            if (!erro.ponto) return;
            const [lon, lat] = erro.ponto;
            L.circleMarker([lat, lon], { pane: 'erros-geometria', radius: 11, color: VERMELHO, weight: 3, fill: false, interactive: false, className: 'marca-erro-geometria' }).addTo(marcasErro);
        });
        const p = lista.find(x => x.erro.ponto);
        if (p && !mapa.getBounds().contains([p.erro.ponto[1], p.erro.ponto[0]])) mapa.panTo([p.erro.ponto[1], p.erro.ponto[0]]);
    }

    /** Feições do desenho com as ocultas pelo filtro de volta, cada uma na posição que tinha na camada */
    function comOcultas(lista) {
        const saida = [];
        let k = 0;
        ocultas.forEach(({ f, i }) => {
            while (saida.length < i && k < lista.length) saida.push(lista[k++]);
            saida.push(f);
        });
        return [...saida, ...lista.slice(k)];
    }

    /** Grava as feições do desenho na camada (com as ocultas pelo filtro). As do desenho que não passam no filtro (novas ou
     * mudadas) saem do desenho, ficam ocultas, e o app avisa */
    function gravar(c) {
        const vis = feicoes(), lista = vis.map(paraCamada), todas = comOcultas(lista), passa = criterioDe(c);
        const sairam = vis.filter((f, k) => !passa(lista[k]));
        bus.emit('salvar-camada', c.id, todas);
        ocultas = todas.map((f, i) => ({ f, i })).filter(x => !passa(x.f));
        state.ocultasEdicao = ocultas.length;
        if (sairam.length) {
            desselecionar();
            removerDoDesenho(sairam.map(f => f.id));
            state.rascunho = feicoes();
            historico = criarHistorico(state.rascunho);   // o desfazer não devolve ao desenho o que agora está oculto
            bus.emit('rascunho', state.rascunho);
        }
        salvo = textoAtual();
        botoes();
        const salva = `"${c.nome}" salva (${todas.length} ${todas.length === 1 ? 'feição' : 'feições'}).`;
        if (!sairam.length) notify(salva, 'sucesso');
        else notify(`${salva} ${sairam.length === 1 ? 'Uma feição não passa' : `${sairam.length} feições não passam`} no filtro da camada e ${sairam.length === 1 ? 'saiu' : 'saíram'} do mapa; continua${sairam.length === 1 ? '' : 'm'} na camada (desligue o filtro para ver).`, 'aviso');
    }

    /** Salvar: valida os polígonos mudados e, com algum inválido, pergunta o que fazer. Devolve true se gravou */
    async function salvar() {
        const c = camada();
        if (!c) return false;
        desselecionar();
        const ruins = invalidas();
        if (ruins.length) {
            marcarErros(ruins);
            const todas = feicoes();
            const lista = ruins.map(({ f, erro }) => `${nomeDe(f, todas.indexOf(f))}: ${erro.motivo}`).join('; ');
            const r = await perguntar({
                titulo: ruins.length === 1 ? 'Polígono inválido' : `${ruins.length} polígonos inválidos`,
                texto: `${ruins.length === 1 ? 'O polígono' : 'Os polígonos'} ${lista}. O ponto do erro está marcado em vermelho no mapa. `
                    + 'Salvar assim mesmo grava a geometria inválida: a área pode sair errada e outros programas podem recusar o arquivo.',
                botoes: [{ valor: 'assim', rotulo: 'Salvar assim mesmo' }, { valor: 'voltar', rotulo: 'Voltar a editar', primario: true }],
            });
            if (!state.editando || camada() !== c) return false;
            if (r !== 'assim') {
                const primeiro = ruins.find(x => feicao(x.f.id));
                if (primeiro) selecionar(primeiro.f.id);
                return false;
            }
            limparErros();
        }
        gravar(c);
        return true;
    }

    /** Sai da edição; com mudança não salva, pergunta. Devolve false se o usuário cancelou */
    async function sair() {
        if (!state.editando) return true;
        if (alterada()) {
            const r = await perguntar({
                titulo: 'Salvar a edição?', texto: `A camada "${camada().nome}" tem mudanças não salvas. Salvar antes de sair da edição?`,
                botoes: [{ valor: 'descartar', rotulo: 'Descartar alterações' }, { valor: 'salvar', rotulo: 'Salvar', primario: true }],
            });
            if (!r) return false;   // janela fechada sem escolher: continua editando
            if (r === 'salvar' && !(await salvar())) return false;
        }
        terminar();
        return true;
    }

    bus.on('pedir-edicao', async (id) => {
        const mesma = state.editando === id;   // pedir a camada em edição termina a edição
        if (!(await sair())) return;
        if (!mesma) comecar(id);
    });
    bus.on('encerrar-edicao', () => { if (state.editando) terminar(); });
    // grupo Ferramentas aberto (ui/ferramentas.js): as ferramentas de edição se recolhem, e a camada continua em edição
    bus.on('grupo-ferramentas', (grupo) => {
        const aberto = !!grupo;
        recolhida = aberto;
        if (aberto && !['pan', 'selecionar'].includes(state.ferramenta)) definirFerramenta('selecionar');
        botoes();
    });
    bEditar.addEventListener('click', () => {
        // inerte: Editar vale para a camada selecionada (pergunta se salva a em edição e passa a editar a selecionada)
        if (inerte) { if (camadaEditavel(state.selecionada)) bus.emit('pedir-edicao', state.selecionada); return; }
        if (state.editando && recolhida) { bus.emit('fechar-ferramentas'); return; }   // volta a mostrar as de edição
        if (state.editando) { sair(); return; }
        if (camadaEditavel(state.selecionada)) comecar(state.selecionada);
        else notify(camadaPorId(state.selecionada) ? 'Camada de imagem: não se edita.' : 'Selecione na lista a camada a editar.');
    });
    bus.on('selecionada', () => { atualizarInercia(); botoes(); });
    bus.on('camadas', () => { if (inerte) marcarInerte(true); botoes(); });
    bSalvar.addEventListener('click', salvar);
    window.addEventListener('beforeunload', (e) => { if (alterada()) { e.preventDefault(); e.returnValue = ''; } });

    // --- eventos do desenho
    draw.on('select', (id) => {
        if (mexendo) return;
        tdSelecionou = true;
        setTimeout(() => { tdSelecionou = false; }, 0);
        const f = draw.getSnapshotFeature(id);
        if (f && f.properties.parteDe) {   // uma parte da múltipla explodida: a seleção continua sendo a múltipla
            parteSel = id;
            if (selecionado !== f.properties.parteDe) { selecionado = f.properties.parteDe; botoes(); anunciar(selecionado); }
            return;
        }
        if (explodida) implodir();
        if (multis.has(selecionado)) { selecionado = null; desenharMultis(); }
        selecionado = id;
        botoes();
        anunciar(id);
    });
    draw.on('deselect', () => {
        if (mexendo) return;
        if (explodida) {
            // saiu da parte: se logo em seguida outra parte (ou outra feição) não for escolhida, a múltipla sai da seleção
            parteSel = null;
            setTimeout(() => {
                if (!explodida || parteSel || state.ferramenta !== 'selecionar') return;
                selecionado = null;
                implodir();
                botoes();
                anunciar(null);
            }, 0);
            return;
        }
        if (multis.has(selecionado)) return;   // a múltipla selecionada não é do Terra Draw
        selecionado = null;
        botoes();
        if (state.ferramenta === 'selecionar') anunciar(null);
    });
    bus.on('feicao-atual', (a) => {
        if (!a || a.camada !== state.editando || a.chave === selecionado || !feicao(a.chave)) return;
        desselecionar();
        selecionar(a.chave);
    });
    bus.on('salvar-edicao', () => { if (alterada()) salvar(); });
    // inserir um vértice arrastando o ponto do meio é um passo só: o Terra Draw termina a inserção (ao começar o arrasto) e
    // depois o arrasto; o arrasto do mesmo gesto (antes de soltar o botão) se junta ao passo da inserção
    let inseriu = null;
    draw.on('finish', (id, ctx) => {
        if (ctx.mode === 'corte') { cortar(id); return; }
        const juntar = ctx.action === 'dragCoordinate' && inseriu === id;
        inseriu = null;
        if (ctx.action === 'insertMidpoint') {
            inseriu = id;
            window.addEventListener('pointerup', () => { inseriu = null; }, { once: true });   // depois do pointerup do Terra Draw (no mapa)
        }
        registrar(juntar);
    });

    // --- ferramentas
    // ferramentas que esperam o toque numa feição do mapa (Mesclar, Separar, Separar sobrepostas, Excluir vértice): a mão de
    // apontar no lugar da mão de mover o mapa (app.css, .escolher-feicao)
    const ESCOLHEM_FEICAO = ['unir', 'separar', 'sobrepostas', 'vertice'];
    bus.on('ferramenta', (nome) => {
        const sim = !!state.editando && ESCOLHEM_FEICAO.includes(nome);
        elMapa.classList.toggle('escolher-feicao', sim);
        if (sim) elMapa.style.removeProperty('cursor');   // o cursor que o Terra Draw deixou (mover, cruz)
    });
    bus.on('ferramenta', (nome) => {
        if (nome !== 'selecionar' && explodida) {   // as outras ferramentas trabalham com a múltipla inteira
            const p = parteSel;
            mexendo = true;
            try { if (p) draw.deselectFeature(p); } catch { /* já saiu */ } finally { mexendo = false; }
            implodir();
        }
        if (nome === 'vertice') {
            const f = selecionado && feicao(selecionado);
            if (!f || !COM_VERTICES.includes(f.geometry.type)) {
                notify('Selecione um polígono ou uma linha.', 'aviso');
                definirFerramenta('selecionar');
                return;
            }
            alvo = f;
            notify('Toque nos vértices a excluir.', 'dica');
        } else if (nome === 'dividir' || nome === 'unir') {
            const f = selecionado && feicao(selecionado);
            if (!f || !['poligono', 'linha'].includes(tipoDe(f))) {
                notify('Selecione um polígono ou uma linha.', 'aviso');
                definirFerramenta('selecionar');
                return;
            }
            alvo = f;
            const linha = tipoDe(f) === 'linha';
            notify(nome === 'dividir' ? `Trace a linha de corte ${linha ? 'cruzando a linha' : 'atravessando o polígono'}${ehMultipla(f.geometry) ? ' (só as partes atravessadas se dividem)' : ''}.`
                : linha ? 'Toque na linha a mesclar.' : 'Toque no polígono a mesclar.', 'dica');
        } else if (nome === 'sobrepostas') {
            const f = selecionado && feicao(selecionado);
            if (!f || tipoDe(f) !== 'poligono') {
                notify('Selecione um polígono.', 'aviso');
                definirFerramenta('selecionar');
                return;
            }
            alvo = f;
            notify('Toque no polígono sobreposto.', 'dica');
        } else if (nome === 'separar') {
            const f = selecionado && feicao(selecionado);
            if (!f || !ehMultipla(f.geometry)) {
                notify('Selecione uma feição múltipla (multipolígono, multilinha ou multiponto).', 'aviso');
                definirFerramenta('selecionar');
                return;
            }
            alvo = f;
            notify('Toque na parte a separar.', 'dica');
        } else alvo = null;
        destacar(alvo && alvo.id);
        marcarVertices(nome === 'vertice' ? alvo : null);
        draw.setMode(inerte ? 'static' : MODO[nome] || 'static');
        if (nome !== 'selecionar' && selecionado) { selecionado = null; desenharMultis(); }
        botoes();
    });

    /** A feição que continua múltipla mantém o id da original (o mapa das múltiplas aceita qualquer id; a simples ganha o do Terra Draw) */
    const mesmoId = (f, id) => (ehMultipla(f.geometry) ? { ...f, id } : f);

    /** Texto da medida de uma geometria (área do polígono, comprimento da linha) */
    function textoMedida(g) {
        const m = medir(g, medidor());
        return m.tipo === 'linha' ? textoDistancia(m.comprimentoM, state.preferencias.comprimento, state.preferencias.casas.comprimento) : textoArea(m.areaM2, state.preferencias.area, false, state.preferencias.casas.area);
    }

    /** Dividir: a linha de corte terminada divide a feição escolhida (nucleo/edicao/dividir.js). A original (mesmo lugar;
     *  a múltipla, mesmo id) fica com o maior pedaço de cada parte atravessada e com as partes não atravessadas; os outros
     *  pedaços viram feições com os atributos dela, logo depois */
    function cortar(idLinha) {
        const linha = draw.getSnapshotFeature(idLinha);
        draw.removeFeatures([idLinha]);
        const original = alvo;
        alvo = null;
        destacar(null);
        if (!original || !linha) { definirFerramenta('selecionar'); return; }
        try {
            const { fica, novos, pedacos, intactas } = dividirFeicao(original.geometry, linha.geometry);
            const { mode, ...props } = original.properties;
            const lugar = ordem.get(original.id);
            removerDoDesenho([original.id]);
            const [idFica] = adicionar([mesmoId(novaFeicao(fica, props), original.id)]);
            if (idFica) ordem.set(idFica, lugar);
            const ids = adicionar(novos.map(g => novaFeicao(g, props)));
            const passo = 1 / (ids.length + 2);
            ids.forEach((id, i) => ordem.set(id, lugar + (i + 1) * passo));   // os pedaços novos ficam logo depois da original
            registrar();
            definirFerramenta('selecionar');
            const medidas = pedacos.map(textoMedida).join('; ');
            const cortadas = partesDe(original.geometry).length - intactas;
            const resto = !ehMultipla(original.geometry) ? ''
                : ` O maior pedaço${cortadas > 1 ? ' de cada parte' : ''} ficou na feição original${intactas ? `, com ${intactas === 1 ? 'a parte não atravessada' : `as ${intactas} partes não atravessadas`}` : ''}.`;
            notify(`Dividido em ${pedacos.length} pedaços: ${medidas}.${resto}`, 'sucesso');
        } catch (e) {
            notify(e.message, 'erro');
            definirFerramenta('selecionar');
            selecionar(original.id);
        }
    }

    // Excluir vértice: os vértices da feição escolhida, marcados no mapa (o Terra Draw só mostra vértices no modo de
    // seleção, em que o toque arrasta ou seleciona); cada toque apaga o mais perto
    mapa.createPane('vertices-excluir').style.zIndex = '650';
    const marcasVertice = L.layerGroup().addTo(mapa);
    function marcarVertices(f) {
        marcasVertice.clearLayers();
        if (!f) return;
        trechos(f.geometry).map(t => (t.fechado ? t.pontos.slice(0, -1) : t.pontos)).flat().forEach(([lon, lat]) => L.circleMarker([lat, lon], { pane: 'vertices-excluir', radius: 7, color: VERMELHO, weight: 2, fillColor: BRANCO, fillOpacity: 1, interactive: false }).addTo(marcasVertice));
    }
    mapa.on('click', (e) => {
        if (state.ferramenta !== 'vertice' || !alvo) return;
        const id = apagarVertice(feicao(alvo.id), e.containerPoint, 'Toque sobre um dos vértices marcados.');
        if (!id) return;
        alvo = feicao(id);
        destacar(alvo.id);
        marcarVertices(alvo);
    });

    /** A geometria (simples ou múltipla) está sob o toque? Polígono: o ponto dentro; linha: a até ALCANCE_LINHA px de um
     *  segmento; ponto: a até ALCANCE_VERTICE px */
    function geometriaSobOToque(g, e) {
        const tipo = tipoDaGeometria(g.type);
        if (tipo === 'poligono') { try { return contemPonto(g, [e.latlng.lng, e.latlng.lat]); } catch { return false; } }
        const tela = ([lon, lat]) => mapa.latLngToContainerPoint([lat, lon]);
        if (tipo === 'ponto') return partesDe(g).some(p => tela(p.coordinates).distanceTo(e.containerPoint) <= ALCANCE_VERTICE);
        return partesDe(g).some(l => l.coordinates.some((c, i) => i > 0 && distSegmento(e.containerPoint, tela(l.coordinates[i - 1]), tela(c)) <= ALCANCE_LINHA));
    }
    const sobOToque = (f, e) => geometriaSobOToque(f.geometry, e);

    // Separar: a parte tocada da feição múltipla escolhida vira uma feição com os mesmos atributos; a original (mesmo id e
    // lugar) fica com as outras. Enquanto a original continua múltipla, a ferramenta segue nela; senão, volta a Selecionar
    // com a parte separada selecionada
    mapa.on('click', (e) => {
        if (state.ferramenta !== 'separar' || !alvo) return;
        const original = feicao(alvo.id);
        const i = original ? partesDe(original.geometry).findIndex(p => geometriaSobOToque(p, e)) : -1;
        if (i < 0) { notify('Toque numa das partes da feição em vermelho.'); return; }
        try {
            const { parte, resto } = separarParte(original.geometry, i);
            const { mode, ...props } = original.properties;
            const lugar = ordem.get(original.id);
            alvo = null;
            destacar(null);
            removerDoDesenho([original.id]);
            const [idResto] = adicionar([mesmoId(novaFeicao(resto, props), original.id)]);
            if (idResto) ordem.set(idResto, lugar);
            const [idParte] = adicionar([novaFeicao(parte, props)]);
            const depois = [...ordem.values()].filter(v => v > lugar).reduce((a, b) => Math.min(a, b), Math.floor(lugar) + 1);
            if (idParte) ordem.set(idParte, (lugar + depois) / 2);   // logo depois da original
            registrar();
            const restam = ehMultipla(resto) ? resto.coordinates.length : 1;
            const medida = tipoDaGeometria(parte.type) === 'ponto' ? '' : `: ${textoMedida(parte)}`;
            if (restam > 1 && idResto) {
                alvo = feicao(idResto);
                destacar(idResto);
                notify(`Parte separada${medida}. A original ficou com ${restam} partes: toque em outra para separar.`, 'sucesso');
            } else {
                definirFerramenta('selecionar');
                if (idParte) selecionar(idParte);
                notify(`Parte separada${medida}. A original voltou a ser uma feição simples.`, 'sucesso');
            }
        } catch (err) {
            notify(err.message, 'erro');
            definirFerramenta('selecionar');
            selecionar(original.id);
        }
    });

    // Unir: a feição selecionada e a tocada, do mesmo tipo (polígono com polígono, linha com linha); vizinhas viram uma
    // feição simples, separadas, uma múltipla
    mapa.on('click', (e) => {
        if (state.ferramenta !== 'unir' || !alvo) return;
        const tipo = tipoDe(alvo);
        const outra = feicoes().find(f => f.id !== alvo.id && tipoDe(f) === tipo && sobOToque(f, e));
        if (!outra) { notify(tipo === 'linha' ? 'Toque numa linha da mesma camada.' : 'Toque num polígono da mesma camada.'); return; }
        const original = alvo;
        alvo = null;
        destacar(null);
        try {
            const unido = tipo === 'linha' ? unirLinhas([original.geometry, outra.geometry]) : unirPoligonos([original.geometry, outra.geometry]);
            const { mode, ...props } = original.properties;
            const lugar = Math.min(ordem.get(original.id), ordem.get(outra.id));
            removerDoDesenho([original.id, outra.id]);
            const [id] = adicionar([novaFeicao(unido, props)]);
            if (id) ordem.set(id, lugar);   // no lugar da primeira das duas
            registrar();
            definirFerramenta('selecionar');
            if (id) selecionar(id);
            const multipla = ehMultipla(unido), medida = textoMedida(unido);
            notify(`${tipo === 'linha' ? (multipla ? 'Multilinha' : 'Linhas mescladas') : (multipla ? 'Multipolígono' : 'Polígonos mesclados')}: ${medida}.`, 'sucesso');
        } catch (err) {
            notify(err.message, 'erro');
            definirFerramenta('selecionar');
            selecionar(original.id);
        }
    });

    // Separar feições sobrepostas: o polígono selecionado (A) e o tocado (B) viram A sem B, B sem A e a área comum, sem
    // atributos, no lugar do primeiro dos dois; a comum fica selecionada (nucleo/edicao/sobrepostas.js)
    mapa.on('click', (e) => {
        if (state.ferramenta !== 'sobrepostas' || !alvo) return;
        const outra = feicoes().find(f => f.id !== alvo.id && tipoDe(f) === 'poligono' && sobOToque(f, e));
        if (!outra) { notify('Toque num polígono da mesma camada que se sobreponha ao selecionado.'); return; }
        const original = alvo;
        alvo = null;
        destacar(null);
        try {
            const { soA, soB, comum } = separarSobrepostas(original.geometry, outra.geometry);
            const lugar = Math.min(ordem.get(original.id), ordem.get(outra.id));
            removerDoDesenho([original.id, outra.id]);
            const novas = [soA, soB, comum].filter(Boolean);
            const ids = adicionar(novas.map(g => novaFeicao(g)));
            ids.forEach((id, k) => ordem.set(id, lugar + k / 10));   // no lugar da primeira das duas, nesta ordem
            registrar();
            definirFerramenta('selecionar');
            if (ids.length) selecionar(ids[ids.length - 1]);
            notify(`${novas.length} polígonos: ${[soA && 'só do primeiro ' + textoMedida(soA), soB && 'só do segundo ' + textoMedida(soB), 'comum ' + textoMedida(comum)].filter(Boolean).join('; ')}.`, 'sucesso');
        } catch (err) {
            notify(err.message, 'erro');
            definirFerramenta('selecionar');
            selecionar(original.id);
        }
    });

    /** Apaga o vértice da feição (simples ou múltipla, em qualquer parte) mais perto do ponto da tela (até ALCANCE_VERTICE
     *  px). Recusa, com aviso, se o anel do polígono (ou da parte) ficaria com menos de 3 vértices, a linha (ou a parte) com
     *  menos de 2, ou o polígono inválido (JSTS). Devolve o id da feição, ou null */
    function apagarVertice(f, ponto, semVertice) {
        if (!f || !COM_VERTICES.includes(f.geometry.type)) return null;
        let melhor = null;
        trechos(f.geometry).forEach((t, k) => t.pontos.forEach(([lon, lat], i) => {
            const d = mapa.latLngToContainerPoint([lat, lon]).distanceTo(ponto);
            if (d <= ALCANCE_VERTICE && (!melhor || d < melhor.d)) melhor = { k, i, d };
        }));
        if (!melhor) { notify(semVertice); return null; }
        const geom = JSON.parse(JSON.stringify(f.geometry));
        const t = trechos(geom)[melhor.k], multipla = ehMultipla(geom);
        if (t.fechado) {
            const anel = t.pontos.slice(0, -1);   // sem o ponto repetido do fechamento
            if (anel.length <= 3) { notify(multipla ? 'Cada parte do multipolígono precisa de pelo menos 3 vértices.' : 'O polígono precisa de pelo menos 3 vértices.', 'erro'); return null; }
            anel.splice(melhor.i === anel.length ? 0 : melhor.i, 1);
            t.pontos.splice(0, t.pontos.length, ...anel, anel[0]);
            const erro = validarPoligono(geom);
            if (erro) { notify(`Vértice mantido: sem ele, o ${multipla ? 'multipolígono' : 'polígono'} ficaria inválido (${erro.motivo}).`, 'erro'); return null; }
        } else {
            if (t.pontos.length <= 2) { notify(multipla ? 'Cada parte da multilinha precisa de pelo menos 2 vértices.' : 'A linha precisa de pelo menos 2 vértices.', 'erro'); return null; }
            t.pontos.splice(melhor.i, 1);
        }
        const eraSelecionada = selecionado === f.id, lugar = ordem.get(f.id);
        if (eraSelecionada) desselecionar();
        removerDoDesenho([f.id]);
        const [novo] = adicionar([{ ...novaFeicao(geom, f.properties), id: f.id }]);
        if (novo) ordem.set(novo, lugar);
        registrar();
        if (novo && eraSelecionada) selecionar(novo);
        return novo || null;
    }

    function excluir(id) {
        if (!feicao(id)) return;
        if (selecionado === id) desselecionar();
        removerDoDesenho([id]);
        registrar();
    }
    bus.on('excluir-feicao', excluir);

    /** Colar feição: a geometria copiada (menu de contexto) entra como feição nova da camada em edição, sem atributos */
    function colar() {
        const c = camada(), g = state.feicaoCopiada;
        if (!c || !g) return;
        if (!aceita(c.tipo, g.type)) { notify(`A camada "${c.nome}" não aceita ${{ poligono: 'polígono', linha: 'linha', ponto: 'ponto' }[tipoDaGeometria(g.type)]}: a feição não foi colada.`, 'erro'); return; }
        desselecionar();
        const [id] = adicionar([novaFeicao(JSON.parse(JSON.stringify(g)))]);
        if (!id) return;
        registrar();
        selecionar(id);
        notify(`Feição colada em "${c.nome}".`, 'sucesso');
    }
    bColar.addEventListener('click', colar);
    bus.on('feicao-copiada', botoes);
    bExcluir.addEventListener('click', () => { if (selecionado) excluir(selecionado); });
    bDesfazer.addEventListener('click', () => restaurar(historico.desfazer()));
    bRefazer.addEventListener('click', () => restaurar(historico.refazer()));
    document.addEventListener('keydown', (e) => {
        if (document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (e.key === 'Delete' && selecionado) excluir(selecionado);
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && state.editando) { e.preventDefault(); salvar(); }
    });

    /** Feição nova vinda do centroide: entra na camada em edição, se o tipo couber */
    bus.on('criar-feicao', (f) => {
        const c = camada();
        if (!c) return;
        if (!aceita(c.tipo, f.geometry.type)) { notify(`A camada "${c.nome}" não aceita ${{ poligono: 'polígono', linha: 'linha', ponto: 'ponto' }[tipoDaGeometria(f.geometry.type)]}.`, 'erro'); return; }
        const ids = adicionar([novaFeicao(f.geometry, f.properties || {})]);
        if (ids.length) registrar();
    });

    bus.on('atributos', (id, props) => {
        if (!feicao(id)) return;
        mudarPropriedades(id, props);
        registrar();
    });

    definirFerramenta(state.ferramenta);
    botoes();
}


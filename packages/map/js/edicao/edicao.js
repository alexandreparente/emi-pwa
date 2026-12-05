import { dividirPoligono } from '../nucleo/edicao/dividir.js';
import { unirPoligonos } from '../nucleo/edicao/unir.js';
import { contemPonto } from '../nucleo/edicao/jsts.js';
import { criarHistorico } from '../nucleo/edicao/historico.js';
import { arredondarGeometria } from '../nucleo/edicao/arredondar.js';
import { validarPoligono } from '../nucleo/edicao/validar.js';
import { aceita, propriedadesDe } from '../nucleo/camadas.js';
import { medir } from '../nucleo/geo/feicoes.js';
import { textoArea } from '../nucleo/geo/textos.js';
import { byId } from '../../componentes/dom.js';
import { perguntar } from '../../componentes/govbr-ds-mod/pergunta/pergunta.js';
import { NAVEGACAO, bus, camadaPorId, camadaVetorial, definirFerramenta, medidor, state } from '../nucleo/estado.js';

/**
 * Edição de uma camada: o botão Editar da caixa de ferramentas (ou bus 'pedir-edicao') põe as feições da camada selecionada na lista no desenho (Terra Draw, globais
 * terraDraw e terraDrawLeafletAdapter, sobre o Leaflet) e liga a caixa de ferramentas; sem camada em edição o desenho fica
 * vazio e as ferramentas, inativas. Ferramentas: selecionar e editar vértices (mover; inserir pelo ponto do meio), desenhar
 * polígono, linha ou ponto (só o tipo da camada), dividir (nucleo/edicao/dividir.js; linha tracejada) e unir (unir.js), ativos
 * só com um polígono selecionado, excluir vértice (com um polígono ou uma linha selecionados: os vértices aparecem marcados e
 * cada toque apaga o mais perto; recusa se faltarem vértices ou se o polígono ficar inválido, JSTS), excluir, desfazer e
 * refazer (historico.js) e Salvar, que devolve as feições à camada (bus 'salvar-camada'). Terminar a edição com mudanças
 * não salvas pergunta se deve salvar. As feições do desenho ficam em state.rascunho (bus 'rascunho').
 * Ao traçar polígono ou linha, cada vértice aparece como um círculo com borda (showCoordinatePoints do Terra Draw); no
 * polígono, o vértice que faria as bordas se cruzarem é recusado (ValidateNotSelfIntersecting, também ao arrastar vértices),
 * com um aviso. Salvar valida os polígonos novos ou mudados (nucleo/edicao/validar.js, JSTS): com algum inválido, marca o
 * ponto do erro no mapa e pergunta: Voltar a editar ou Salvar assim mesmo.
 * Escuta: 'pedir-edicao' (id), 'encerrar-edicao' (sem perguntar), 'ferramenta', 'criar-feicao' (feição GeoJSON),
 * 'atributos' (id, { coluna: valor }), 'excluir-vertice' (id, ponto da tela), 'excluir-feicao' (id), 'salvar-edicao' (Salvar da
 * tabela), 'feicao-atual' (a tabela escolheu uma feição: seleciona no desenho). Avisa 'pendente' (há mudança não salva,
 * também em state.pendente) e 'feicao-atual' ({ camada, chave: id do desenho }, ao selecionar no mapa).
 * Recebe: o mapa Leaflet e notify(texto). Devolve: nada. Avisa 'edicao' (id ou null).
 */
const COR = '#ff7a00', COR_SEL = '#e52207', COR_CORTE = '#e52207', BRANCO = '#ffffff', CINZA = '#9e9e9e';
const MODO = { selecionar: 'select', poligono: 'polygon', linha: 'linestring', ponto: 'point', dividir: 'corte', unir: 'static', vertice: 'static', pan: 'static' };
const MODO_DA_GEOMETRIA = { Polygon: 'polygon', LineString: 'linestring', Point: 'point' };
const GUIAS = ['selectionPoint', 'midPoint', 'closingPoint', 'snappingPoint', 'coordinatePoint', 'currentlyDrawing'];
/** Ferramenta → tipos de camada em que ela vale (as outras valem em todas) */
const SO_EM = { poligono: ['poligono', 'misto'], linha: ['linha', 'misto'], ponto: ['ponto', 'misto'], dividir: ['poligono', 'misto'], unir: ['poligono', 'misto'], vertice: ['poligono', 'linha', 'misto'] };
/** Distância (px) do toque ao vértice, em "Excluir vértice" */
const ALCANCE_VERTICE = 24;

function criarDesenho(mapa, avisarCruzamento, carregando) {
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
    const vertices = { midpoints: true, draggable: true, deletable: false };
    // durante Dividir e Unir, a feição escolhida fica em destaque (alvo) e as demais, acinzentadas (apagada)
    const cor = (f) => (f.properties.apagada ? CINZA : f.properties.alvo ? COR_SEL : COR);
    const poli = { fillColor: cor, outlineColor: cor, outlineWidth: (f) => (f.properties.alvo ? 3 : 2), fillOpacity: (f) => (f.properties.apagada ? 0.08 : f.properties.alvo ? 0.3 : 0.25),
        closingPointColor: BRANCO, closingPointOutlineColor: COR, snappingPointColor: COR };
    const lin = { lineStringColor: cor, lineStringWidth: 3, closingPointColor: BRANCO, closingPointOutlineColor: COR, snappingPointColor: COR };
    return new TerraDraw({
        adapter: new TerraDrawLeafletAdapter({ lib: L, map: mapa, coordinatePrecision: 9 }),
        modes: [
            new TerraDrawSelectMode({
                flags: {
                    polygon: { feature: { draggable: false, coordinates: vertices, validation: semCruzar } },
                    linestring: { feature: { draggable: false, coordinates: vertices } },
                    point: { feature: { draggable: true } },
                },
                styles: {
                    selectedPolygonColor: COR_SEL, selectedPolygonOutlineColor: COR_SEL, selectedPolygonFillOpacity: 0.2, selectedPolygonOutlineWidth: 3,
                    selectedLineStringColor: COR_SEL, selectedLineStringWidth: 4, selectedPointColor: COR_SEL, selectedPointOutlineColor: BRANCO,
                    selectionPointColor: BRANCO, selectionPointOutlineColor: COR_SEL, selectionPointWidth: 6,
                    midPointColor: COR_SEL, midPointOutlineColor: BRANCO, midPointWidth: 4,
                },
            }),
            new TerraDrawPolygonMode({ styles: { ...poli, ...pontos }, snapping: { toCoordinate: true }, showCoordinatePoints: true, validation: semCruzar }),
            new TerraDrawLineStringMode({ styles: { ...lin, ...pontos }, snapping: { toCoordinate: true }, showCoordinatePoints: true }),
            new TerraDrawPointMode({ styles: { pointColor: cor, pointOutlineColor: BRANCO, pointWidth: 7, pointOutlineWidth: 2 } }),
            new TerraDrawLineStringMode({ modeName: 'corte', styles: { lineStringColor: COR_CORTE, lineStringWidth: 3, lineStringDash: [8, 6], closingPointColor: BRANCO, closingPointOutlineColor: COR_CORTE }, snapping: { toLine: true, toCoordinate: true } }),
        ],
    });
}

/** Feição do desenho → feição da camada (a geometria e os atributos, sem as marcas do desenho) */
const paraCamada = (f) => ({ type: 'Feature', geometry: f.geometry, properties: propriedadesDe(f) });

export function iniciarEdicao(mapa, notify) {
    let ultimoAviso = 0;
    let carregando = false;   // o app está pondo feições no desenho (addFeatures), sem a validação do traçado
    const draw = criarDesenho(mapa, () => {
        if (Date.now() - ultimoAviso < 2500) return;
        ultimoAviso = Date.now();
        notify('Vértice recusado: as bordas do polígono se cruzariam.');
    }, () => carregando);
    // pontos dos erros de geometria achados ao salvar (somem na próxima mudança)
    mapa.createPane('erros-geometria').style.zIndex = '660';
    const marcasErro = L.layerGroup().addTo(mapa);
    const limparErros = () => marcasErro.clearLayers();
    draw.start();
    draw.setMode('static');
    let selecionado = null;      // id da feição selecionada no desenho
    let alvo = null;             // feição escolhida antes de Dividir ou Unir
    let historico = criarHistorico([]);
    let salvo = '[]';            // feições da camada como estão guardadas (JSON), para saber se há mudança não salva

    /** Feições do desenho, sem os pontos de apoio */
    const feicoes = () => draw.getSnapshot().filter(f => MODO_DA_GEOMETRIA[f.geometry.type] === f.properties.mode && !GUIAS.some(g => f.properties[g]));
    const feicao = (id) => feicoes().find(f => f.id === id) || null;
    const textoAtual = () => JSON.stringify(feicoes().map(paraCamada));
    const alterada = () => !!state.editando && textoAtual() !== salvo;
    const camada = () => camadaPorId(state.editando);

    function adicionar(lista) {
        carregando = true;
        let r;
        try { r = draw.addFeatures(lista); } finally { carregando = false; }
        const ruins = r.filter(x => !x.valid);
        if (ruins.length) notify('Desenho recusado: ' + (ruins[0].reason || 'geometria inválida') + '.');
        return r.filter(x => x.valid).map(x => x.id);
    }

    const novaFeicao = (geometry, { alvo, apagada, selected, coordinatePointIds, ...properties } = {}) => ({ type: 'Feature', geometry: arredondarGeometria(geometry), properties: { nome: '', observacao: '', ...properties, mode: MODO_DA_GEOMETRIA[geometry.type] } });

    /** Destaca a feição de Dividir ou Unir e acinzenta as demais (id null: todas voltam ao normal) */
    function destacar(id) {
        feicoes().forEach(f => {
            const alvo = f.id === id, apagada = !!id && !alvo;
            if (!!f.properties.alvo !== alvo || !!f.properties.apagada !== apagada) draw.updateFeatureProperties(f.id, { alvo, apagada });
        });
    }

    // --- caixa de ferramentas
    const botoesFerramenta = [...document.querySelectorAll('.caixa-ferramentas [data-ferramenta]')].filter(b => !NAVEGACAO.includes(b.dataset.ferramenta));   // Pan e Selecionar valem fora da edição (ui/ferramentas.js)
    const bEditar = byId('ferr-editar');
    const bExcluir = byId('ferr-excluir'), bDesfazer = byId('ferr-desfazer'), bRefazer = byId('ferr-refazer'), bSalvar = byId('ferr-salvar');
    function botoes() {
        const c = camada();
        bEditar.disabled = !c && !camadaVetorial(state.selecionada);
        bEditar.classList.toggle('ativa', !!c);
        bEditar.setAttribute('aria-pressed', String(!!c));
        bEditar.title = c ? `Terminar a edição de "${c.nome}"` : 'Editar a camada selecionada na lista (liga e desliga a edição)';
        botoesFerramenta.forEach(b => { b.disabled = !c || (SO_EM[b.dataset.ferramenta] && !SO_EM[b.dataset.ferramenta].includes(c.tipo)); });
        // Dividir e Unir: só com um polígono selecionado (ou enquanto a ferramenta está em uso)
        const poligono = selecionado && feicao(selecionado) && feicao(selecionado).geometry.type === 'Polygon';
        ['dividir', 'unir'].forEach(n => { const b = byId('ferr-' + n); if (!b.disabled && !poligono && state.ferramenta !== n) b.disabled = true; });
        // Excluir vértice: só com um polígono ou uma linha selecionados (ou enquanto a ferramenta está em uso)
        const comVertices = selecionado && feicao(selecionado) && ['Polygon', 'LineString'].includes(feicao(selecionado).geometry.type);
        const bVertice = byId('ferr-vertice');
        if (!bVertice.disabled && !comVertices && state.ferramenta !== 'vertice') bVertice.disabled = true;
        bExcluir.disabled = !c || !selecionado;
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
    function registrar() {
        limparErros();
        const lista = feicoes();
        state.rascunho = lista;
        historico.registrar(lista);
        bus.emit('rascunho', lista);
        botoes();
    }

    function desselecionar() {
        if (selecionado) { try { draw.deselectFeature(selecionado); } catch { /* já saiu */ } }
        selecionado = null;
    }

    function selecionar(id) {
        if (draw.getMode() !== 'select') definirFerramenta('selecionar');
        try { draw.selectFeature(id); } catch { /* fora do modo de seleção */ }
    }

    function restaurar(lista) {
        if (!lista) return;
        desselecionar();
        draw.clear();
        adicionar(lista.map(f => novaFeicao(f.geometry, f.properties)));
        if (state.ferramenta === 'vertice') definirFerramenta('selecionar');   // as feições voltaram com outros ids
        state.rascunho = feicoes();
        bus.emit('rascunho', state.rascunho);
        botoes();
    }

    // --- entrar e sair da edição
    function comecar(id) {
        const c = camadaVetorial(id);
        if (!c) return;
        state.editando = id;
        draw.clear();
        const aceitas = c.feicoes.filter(f => aceita(c.tipo, f.geometry.type));
        const ids = adicionar(aceitas.map(f => novaFeicao(f.geometry, f.properties)));
        // a feição escolhida na tabela (pela posição na camada) continua escolhida, agora pelo id no desenho
        const a = state.feicaoAtual, antes = a && a.camada === id && typeof a.chave === 'number' ? ids[aceitas.indexOf(c.feicoes[a.chave])] : null;
        if (a && a.camada === id) { state.feicaoAtual = null; bus.emit('feicao-atual', null); }
        state.rascunho = feicoes();
        salvo = textoAtual();
        historico = criarHistorico(state.rascunho);
        selecionado = null;
        bus.emit('edicao', id);
        bus.emit('rascunho', state.rascunho);
        definirFerramenta(c.tipo === 'misto' || c.feicoes.length ? 'selecionar' : c.tipo);
        if (antes) selecionar(antes);
        notify(`Editando "${c.nome}". ${c.feicoes.length ? 'Toque numa feição para editar os vértices.' : 'Desenhe com as ferramentas à direita.'} Toque em Salvar para guardar.`);
    }

    function terminar() {
        desselecionar();
        anunciar(null);
        limparErros();
        alvo = null;
        draw.clear();
        state.editando = null;
        state.rascunho = [];
        salvo = '[]';
        historico = criarHistorico([]);
        definirFerramenta(state.ferramenta === 'selecionar' ? 'selecionar' : 'pan');   // fora da edição, só Pan e Selecionar
        bus.emit('edicao', null);
        bus.emit('rascunho', []);
    }

    /** Polígonos novos ou mudados desde o último Salvar que são inválidos: [{ f, erro }] */
    function invalidas() {
        const salvas = new Set(JSON.parse(salvo).map(f => JSON.stringify(f.geometry)));
        return feicoes().filter(f => f.geometry.type === 'Polygon' && !salvas.has(JSON.stringify(f.geometry)))
            .map(f => ({ f, erro: validarPoligono(f.geometry) })).filter(x => x.erro);
    }

    const nomeDe = (f, i) => (f.properties.nome ? `"${f.properties.nome}"` : `nº ${i + 1}`);

    /** Marca no mapa o ponto do erro de cada polígono inválido e enquadra o primeiro, se estiver fora da tela */
    function marcarErros(lista) {
        limparErros();
        lista.forEach(({ erro }) => {
            if (!erro.ponto) return;
            const [lon, lat] = erro.ponto;
            L.circleMarker([lat, lon], { pane: 'erros-geometria', radius: 11, color: COR_SEL, weight: 3, fill: false, interactive: false, className: 'marca-erro-geometria' }).addTo(marcasErro);
        });
        const p = lista.find(x => x.erro.ponto);
        if (p && !mapa.getBounds().contains([p.erro.ponto[1], p.erro.ponto[0]])) mapa.panTo([p.erro.ponto[1], p.erro.ponto[0]]);
    }

    /** Grava as feições do desenho na camada */
    function gravar(c) {
        const lista = feicoes().map(paraCamada);
        bus.emit('salvar-camada', c.id, lista);
        salvo = JSON.stringify(lista);
        botoes();
        notify(`Camada "${c.nome}" salva (${lista.length} ${lista.length === 1 ? 'feição' : 'feições'}).`);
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
    bEditar.addEventListener('click', () => {
        if (state.editando) { sair(); return; }
        if (camadaVetorial(state.selecionada)) comecar(state.selecionada);
        else notify(camadaPorId(state.selecionada) ? 'Camada de imagem: não se edita.' : 'Selecione na lista a camada a editar.');
    });
    bus.on('selecionada', botoes);
    bus.on('camadas', botoes);
    bSalvar.addEventListener('click', salvar);
    window.addEventListener('beforeunload', (e) => { if (alterada()) { e.preventDefault(); e.returnValue = ''; } });

    // --- eventos do desenho
    draw.on('select', (id) => { selecionado = id; botoes(); anunciar(id); });
    draw.on('deselect', () => { selecionado = null; botoes(); if (state.ferramenta === 'selecionar') anunciar(null); });
    bus.on('feicao-atual', (a) => {
        if (!a || a.camada !== state.editando || a.chave === selecionado || !feicao(a.chave)) return;
        desselecionar();
        selecionar(a.chave);
    });
    bus.on('salvar-edicao', () => { if (alterada()) salvar(); });
    draw.on('finish', (id, ctx) => {
        if (ctx.mode === 'corte') { cortar(id); return; }
        registrar();
    });

    // --- ferramentas
    bus.on('ferramenta', (nome) => {
        if (nome === 'vertice') {
            const f = selecionado && feicao(selecionado);
            if (!f || !['Polygon', 'LineString'].includes(f.geometry.type)) {
                notify('Selecione um polígono ou uma linha antes de excluir vértices.');
                definirFerramenta('selecionar');
                return;
            }
            alvo = f;
            notify('Toque nos vértices que devem sair. Para terminar, escolha outra ferramenta.');
        } else if (nome === 'dividir' || nome === 'unir') {
            const f = selecionado && feicao(selecionado);
            if (!f || f.geometry.type !== 'Polygon') {
                notify(`Selecione um polígono antes de ${nome === 'dividir' ? 'dividir' : 'unir'}.`);
                definirFerramenta('selecionar');
                return;
            }
            alvo = f;
            notify(nome === 'dividir' ? 'Desenhe uma linha que atravesse o polígono (passe um pouco da borda). Toque no último ponto para terminar.'
                : 'Toque no polígono vizinho, que será unido ao selecionado.');
        } else alvo = null;
        destacar(alvo && alvo.id);
        marcarVertices(nome === 'vertice' ? alvo : null);
        draw.setMode(MODO[nome] || 'static');
        if (nome !== 'selecionar') selecionado = null;
        botoes();
    });

    function cortar(idLinha) {
        const linha = draw.getSnapshotFeature(idLinha);
        draw.removeFeatures([idLinha]);
        const original = alvo;
        alvo = null;
        destacar(null);
        if (!original || !linha) { definirFerramenta('selecionar'); return; }
        try {
            const partes = dividirPoligono(original.geometry, linha.geometry);
            const { mode, ...props } = original.properties;
            draw.removeFeatures([original.id]);
            const ids = adicionar(partes.map(g => novaFeicao(g, props)));
            registrar();
            definirFerramenta('selecionar');
            const areas = partes.map(g => textoArea(medir(g, medidor()).areaM2, state.preferencias.area, false));
            notify(`Polígono dividido em ${ids.length} partes: ${areas.join('; ')}. Toque em Salvar para guardar.`);
        } catch (e) {
            notify(e.message);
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
        const aneis = f.geometry.type === 'Polygon' ? f.geometry.coordinates.map(a => a.slice(0, -1)) : [f.geometry.coordinates];
        aneis.flat().forEach(([lon, lat]) => L.circleMarker([lat, lon], { pane: 'vertices-excluir', radius: 7, color: COR_SEL, weight: 2, fillColor: BRANCO, fillOpacity: 1, interactive: false }).addTo(marcasVertice));
    }
    mapa.on('click', (e) => {
        if (state.ferramenta !== 'vertice' || !alvo) return;
        const id = apagarVertice(feicao(alvo.id), e.containerPoint, 'Toque sobre um dos vértices marcados.');
        if (!id) return;
        alvo = feicao(id);
        destacar(alvo.id);
        marcarVertices(alvo);
    });

    mapa.on('click', (e) => {
        if (state.ferramenta !== 'unir' || !alvo) return;
        const lonLat = [e.latlng.lng, e.latlng.lat];
        const vizinho = feicoes().find(f => f.id !== alvo.id && f.geometry.type === 'Polygon' && contemPonto(f.geometry, lonLat));
        if (!vizinho) { notify('Toque dentro de um polígono vizinho, da mesma camada.'); return; }
        const original = alvo;
        alvo = null;
        destacar(null);
        try {
            const unido = unirPoligonos([original.geometry, vizinho.geometry]);
            const { mode, ...props } = original.properties;
            draw.removeFeatures([original.id, vizinho.id]);
            const [id] = adicionar([novaFeicao(unido, props)]);
            registrar();
            definirFerramenta('selecionar');
            if (id) selecionar(id);
            notify(`Polígonos unidos: ${textoArea(medir(unido, medidor()).areaM2, state.preferencias.area, false)}.`);
        } catch (err) {
            notify(err.message);
            definirFerramenta('selecionar');
            selecionar(original.id);
        }
    });

    /** Apaga o vértice da feição mais perto do ponto da tela (até ALCANCE_VERTICE px). Recusa, com aviso, se o polígono
     *  ficaria com menos de 3 vértices, a linha com menos de 2, ou o polígono inválido. Devolve o id da feição, ou null */
    function apagarVertice(f, ponto, semVertice) {
        if (!f || f.geometry.type === 'Point') return null;
        const aneis = f.geometry.type === 'Polygon' ? f.geometry.coordinates : [f.geometry.coordinates];
        let melhor = null;
        aneis.forEach((anel, a) => anel.forEach(([lon, lat], i) => {
            const d = mapa.latLngToContainerPoint([lat, lon]).distanceTo(ponto);
            if (d <= ALCANCE_VERTICE && (!melhor || d < melhor.d)) melhor = { a, i, d };
        }));
        if (!melhor) { notify(semVertice); return null; }
        const geom = JSON.parse(JSON.stringify(f.geometry));
        if (geom.type === 'Polygon') {
            const anel = geom.coordinates[melhor.a].slice(0, -1);   // sem o ponto repetido do fechamento
            if (anel.length <= 3) { notify('O polígono precisa de pelo menos 3 vértices.'); return null; }
            anel.splice(melhor.i === anel.length ? 0 : melhor.i, 1);
            geom.coordinates[melhor.a] = [...anel, anel[0]];
            const erro = validarPoligono(geom);
            if (erro) { notify(`Vértice mantido: sem ele, o polígono ficaria inválido (${erro.motivo}).`); return null; }
        } else {
            if (geom.coordinates.length <= 2) { notify('A linha precisa de pelo menos 2 vértices.'); return null; }
            geom.coordinates.splice(melhor.i, 1);
        }
        const eraSelecionada = selecionado === f.id;
        if (eraSelecionada) desselecionar();
        draw.removeFeatures([f.id]);
        const [novo] = adicionar([{ ...novaFeicao(geom, f.properties), id: f.id }]);
        registrar();
        if (novo && eraSelecionada) selecionar(novo);
        return novo || null;
    }
    bus.on('excluir-vertice', (id, ponto) => apagarVertice(feicao(id), ponto, 'Nenhum vértice perto. Abra o menu sobre o vértice que deve sair.'));

    function excluir(id) {
        if (!feicao(id)) return;
        if (selecionado === id) desselecionar();
        draw.removeFeatures([id]);
        registrar();
    }
    bus.on('excluir-feicao', excluir);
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
        if (!aceita(c.tipo, f.geometry.type)) { notify(`A camada "${c.nome}" não aceita ${{ Polygon: 'polígono', LineString: 'linha', Point: 'ponto' }[f.geometry.type]}.`); return; }
        const ids = adicionar([novaFeicao(f.geometry, f.properties || {})]);
        if (ids.length) registrar();
    });

    bus.on('atributos', (id, props) => {
        if (!feicao(id)) return;
        draw.updateFeatureProperties(id, props);
        registrar();
    });

    definirFerramenta(state.ferramenta);
    botoes();
}


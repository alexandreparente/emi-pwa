import { criterioDe } from '../nucleo/filtro-regras.js';
import { colunaRotulo, textoRotulo } from '../nucleo/camadas-regras.js';
import { medir, partesDe, tipoDaGeometria } from '../nucleo/geo/feicoes.js';
import { textoArea, textoCoordenada, textoDistancia } from '../nucleo/geo/textos.js';
import { byId } from '#interface/componentes/dom.js';
import { bus, camadaPorId, camadaVetorial, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Rótulos no mapa (botões Rótulos e Rotular medidas da caixa de ferramentas), ligados e desligados por camada (`rotulos` e
 * `medidas` da camada, guardados com ela): os botões valem para a camada selecionada na lista, mostram o estado dela
 * (azul cheio = ligado) e ficam inativos sem camada selecionada ou com uma camada de imagem (ou a trilha) selecionada.
 *  - Rótulos: o nome de cada feição (no ponto na superfície do polígono, no meio da linha, ao lado do ponto), conforme
 *    Configurações > Rótulos > Nome (preferencias.rotuloNome): o valor da coluna escolhida na camada
 *    (Propriedades > Rótulo; padrão, a primeira: Nome), o número da linha (o Nº da tabela de atributos: a posição entre as
 *    feições que passam no filtro; na camada em edição, no desenho) ou nada;
 *  - Rotular medidas: o que a aba Rótulos das Configurações marca para cada tipo (preferencias.rotulos): no polígono, área
 *    (Albers, a mesma das propriedades), perímetro, comprimento de cada lado e nº de cada vértice; na linha, comprimento
 *    total, de cada segmento e nº de cada vértice; no ponto, o nº dele na camada e as coordenadas geográficas. Comprimentos
 *    geodésicos, nas unidades e no formato de coordenadas das Configurações.
 * Valem para as camadas visíveis e para a camada em edição (como está no desenho). Para não encher o mapa, só entram as
 * feições à vista e grandes o bastante na tela (rótulo: 40 px; área e perímetro: 60 px; lado ou segmento: 70 px; vértices a
 * 20 px um do outro), até MAXIMO rótulos.
 * O tamanho da fonte é o de Configurações > Rótulos (preferencias.rotulosFonte). O texto tem contorno branco (app.css, .rotulo-mapa) e não recebe cliques.
 * Recebe: o mapa Leaflet. Devolve: nada.
 */
const MIN_NOME = 40, MIN_AREA = 60, MIN_SEGMENTO = 70, MIN_VERTICE = 20, MAXIMO = 400;
/** Linha de um rótulo no tamanho dela (px, preferencias.rotulosFonte) */
const comFonte = (px, html) => `<span style="font-size:${px}px">${html}</span>`;
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function iniciarRotulos(mapa) {
    mapa.createPane('rotulos').style.zIndex = '650';
    const grupo = L.layerGroup().addTo(mapa);
    const bRotulos = byId('ferr-rotulos'), bMedidas = byId('ferr-medidas');
    let quadro = 0;

    function rotulo([lat, lon], html, classe = '') {
        grupo.addLayer(L.marker([lat, lon], { pane: 'rotulos', interactive: false, keyboard: false,
            icon: L.divIcon({ className: 'rotulo-mapa ' + classe, html: `<span>${html}</span>`, iconSize: [0, 0] }) }));
    }

    const tela = ([lon, lat]) => mapa.latLngToContainerPoint([lat, lon]);

    /** Caixa da geometria na tela (px) */
    function caixa(coords) {
        const ps = coords.map(tela);
        const xs = ps.map(p => p.x), ys = ps.map(p => p.y);
        return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    }

    /** Camadas a rotular, com o que mostrar em cada uma: { feicoes, coluna, medidas } (coluna: a dos rótulos, ou null) (a em edição, como está no desenho, e as
     * visíveis; só as que têm rótulos ou medidas ligados) */
    function porCamada() {
        const item = (c, feicoes) => ({ feicoes, coluna: c.rotulos ? colunaRotulo(c) : null, medidas: !!c.medidas });
        const lista = state.camadas.filter(c => c.visivel && c.tipo !== 'imagem' && c.id !== state.editando).map(c => item(c, c.feicoes.filter(criterioDe(c))));   // só as que passam no filtro
        const ed = state.editando && camadaPorId(state.editando);
        return (ed ? [item(ed, state.rascunho), ...lista] : lista).filter(x => x.coluna || x.medidas);
    }

    function desenhar() {
        quadro = 0;
        grupo.clearLayers();
        const camadas = porCamada();
        if (!camadas.length) return;
        const t = mapa.getSize(), pref = state.preferencias, nenhuma = { poligono: {}, linha: {}, ponto: {} };
        const fontes = pref.rotulosFonte;
        let op = nenhuma;
        let n = 0;
        const cabe = () => n < MAXIMO;
        const naTela = (p) => p.x >= 0 && p.y >= 0 && p.x <= t.x && p.y <= t.y;
        const distancia = (m) => esc(textoDistancia(m, pref.comprimento, pref.casas.comprimento));
        /** Comprimento de cada segmento grande o bastante na tela, no meio dele */
        function segmentos(coords, px) {
            for (let i = 1; i < coords.length && cabe(); i++) {
                const a = coords[i - 1], b = coords[i], pa = tela(a), pb = tela(b);
                if (pa.distanceTo(pb) < MIN_SEGMENTO) continue;
                const meio = [(a[1] + b[1]) / 2, (a[0] + b[0]) / 2];
                if (!naTela(tela([meio[1], meio[0]]))) continue;
                rotulo(meio, comFonte(px, distancia(medidor().distancia([a[1], a[0]], [b[1], b[0]]))), 'rotulo-segmento');
                n++;
            }
        }
        /** Nº de cada vértice (1, 2, ...; no anel fechado, sem repetir o último), pulando os muito perto do anterior rotulado */
        function vertices(coords, fechado, px) {
            const lista = fechado ? coords.slice(0, -1) : coords;
            let antes = null;
            for (let i = 0; i < lista.length && cabe(); i++) {
                const p = tela(lista[i]);
                if (!naTela(p) || (antes && p.distanceTo(antes) < MIN_VERTICE)) continue;
                rotulo([lista[i][1], lista[i][0]], comFonte(px, String(i + 1)), 'rotulo-vertice');
                antes = p;
                n++;
            }
        }
        for (const { feicoes, coluna, medidas } of camadas) {
            op = medidas ? pref.rotulos : nenhuma;
            let nPonto = 0, linha = 0;
            for (const f of feicoes) {
                linha++;
                if (!cabe()) break;
                const g = f.geometry, nome = !coluna ? '' : pref.rotuloNome === 'linha' ? String(linha) : pref.rotuloNome === 'nenhum' ? '' : textoRotulo(f, coluna);
                if (g.type === 'Point') nPonto++;
                const tipo = tipoDaGeometria(g.type), partes = partesDe(g);   // a feição múltipla: um rótulo só; lados e vértices de cada parte
                const todas = partes.flatMap(x => (tipo === 'poligono' ? x.coordinates.flat() : tipo === 'linha' ? x.coordinates : [x.coordinates]));
                const c = caixa(todas);
                if (c.x1 < 0 || c.y1 < 0 || c.x0 > t.x || c.y0 > t.y) continue;   // fora da tela
                const lado = Math.max(c.x1 - c.x0, c.y1 - c.y0);
                if (g.type === 'Point') {
                    const [lon, lat] = g.coordinates;
                    const linhas = [];
                    if (nome) linhas.push(comFonte(fontes.nome, `<strong>${esc(nome)}</strong>`));
                    if (op.ponto.numero) linhas.push(comFonte(fontes.ponto.numero, String(nPonto)));
                    if (op.ponto.coordenadas) linhas.push(comFonte(fontes.ponto.coordenadas, esc(textoCoordenada(lat, lon, pref.coordenadas, pref.casas[pref.coordenadas]))));
                    if (linhas.length) { rotulo([lat, lon], linhas.join('<br>'), 'rotulo-ponto'); n++; }
                    continue;
                }
                const o = tipo === 'poligono' ? op.poligono : op.linha, px = fontes[tipo];
                const linhas = [];
                if (nome && lado >= MIN_NOME) linhas.push(comFonte(fontes.nome, `<strong>${esc(nome)}</strong>`));
                if (lado >= MIN_AREA && (o.area || o.perimetro || o.total)) {
                    const m = medir(g, medidor());
                    if (o.area) linhas.push(comFonte(px.area, esc(textoArea(m.areaM2, pref.area, false, pref.casas.area))));
                    if (o.perimetro) linhas.push(comFonte(px.perimetro, 'Perímetro ' + distancia(m.perimetroM)));
                    if (o.total) linhas.push(comFonte(px.total, distancia(m.comprimentoM)));
                }
                if (tipo === 'poligono') {
                    const ponto = linhas.length ? medir(g).ponto : null;
                    if (ponto) { rotulo(ponto, linhas.join('<br>'), 'rotulo-area'); n++; }
                    partes.forEach(x => {
                        if (o.segmento) x.coordinates.forEach(anel => segmentos(anel, px.segmento));
                        if (o.vertice) x.coordinates.forEach(anel => vertices(anel, true, px.vertice));
                    });
                    continue;
                }
                if (linhas.length) {   // no meio da linha (na multilinha, da parte com mais vértices)
                    const l = partes.reduce((a, b) => (b.coordinates.length > a.coordinates.length ? b : a)).coordinates;
                    const meio = l[Math.floor((l.length - 1) / 2)];
                    rotulo([meio[1], meio[0]], linhas.join('<br>'), 'rotulo-linha');
                    n++;
                }
                partes.forEach(x => {
                    if (o.segmento) segmentos(x.coordinates, px.segmento);
                    if (o.vertice) vertices(x.coordinates, false, px.vertice);
                });
            }
        }
    }

    const agendar = () => { if (!quadro) quadro = requestAnimationFrame(desenhar); };

    /** Os dois botões mostram o estado da camada selecionada; sem camada vetorial selecionada, ficam inativos */
    const BOTOES = [[bRotulos, 'rotulos', 'Rótulos das feições', 'a coluna escolhida nas propriedades'], [bMedidas, 'medidas', 'Rotular medidas', 'as medidas']];
    function atualizarBotoes() {
        const c = camadaVetorial(state.selecionada);
        BOTOES.forEach(([b, chave, nome]) => {
            const ligado = !!(c && c[chave]);
            b.disabled = !c;
            b.classList.toggle('ativa', ligado);
            b.setAttribute('aria-pressed', String(ligado));
            b.title = nome;
        });
    }
    function alternar(chave) {
        const c = camadaVetorial(state.selecionada);
        if (!c) return;
        bus.emit('alternar-rotulos', c.id, chave);   // a seção de camadas muda e guarda
        atualizarBotoes();
        desenhar();
    }
    bRotulos.addEventListener('click', () => alternar('rotulos'));
    bMedidas.addEventListener('click', () => alternar('medidas'));
    mapa.on('moveend zoomend', agendar);
    ['camadas', 'rascunho', 'edicao', 'preferencias'].forEach(ev => bus.on(ev, agendar));
    ['camadas', 'selecionada', 'edicao'].forEach(ev => bus.on(ev, atualizarBotoes));
    atualizarBotoes();
}

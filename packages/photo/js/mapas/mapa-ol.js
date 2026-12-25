import { corDeContraste, resolverEstilo, TRACO_PADRAO } from '../nucleo/geo/estilo-sobreposicao.js';
import { desenharPonto, tracoCanvas } from '#nucleo/vector/estilo-canvas.js';
import { createXYZ, Feature, Fill, fromExtent, fromLonLat, ImageTile, LineString, Map as MapaOl, MouseWheelZoom, PinchZoom, Point, Polygon, Stroke, Style, Text, TileLayer, toLonLat, VectorLayer, VectorSource, View } from '../../vendor/ol/ol.min.js';

/**
 * Desenho dos mapas do relatório pelo OpenLayers, num canvas: os blocos do mapa base, as camadas carregadas e os retângulos dos mapas de seção.
 * `vista` = { lat, lon, z }: o centro e o zoom, que pode ser fracionário.
 */
const PRAZO = 10000;
const grade = createXYZ({ tileSize: 256, maxZoom: 19 });
const ponto = ([lat, lon]) => fromLonLat([lon, lat]);

const resolucao = (z) => grade.getResolution(0) / 2 ** z;
const criarVista = (vista) => new View({ center: ponto([vista.lat, vista.lon]), resolution: resolucao(vista.z), multiWorld: true, showFullExtent: true });

function criarMapa(target, W, H, vista, densidade, layers) {
    const mapa = new MapaOl({ target, controls: [], interactions: [], pixelRatio: densidade, maxTilesLoading: Infinity, layers, view: criarVista(vista) });
    mapa.setSize([W, H]);
    return mapa;
}

const fonte = (provedor) => new ImageTile({ url: (z, x, y) => provedor.url(z, x, y), crossOrigin: 'anonymous', maxZoom: 19, zDirection: -1, transition: 0 });

/** Vista que mostra todos os pontos [lat, lon] num mapa de W × H px, com margem, no maior zoom inteiro até `maximo` */
export function enquadrar(pontos, W, H, maximo = 16) {
    const xy = pontos.map(ponto), xs = xy.map(p => p[0]), ys = xy.map(p => p[1]), m = Math.min(W, H) * 0.12;
    const view = new View({ multiWorld: true, showFullExtent: true });
    view.fit([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], { size: [W, H], padding: [m, m, m, m], maxZoom: maximo });
    const [lon, lat] = toLonLat(view.getCenter());
    return { lat, lon, z: Math.max(0, Math.floor(view.getZoom() + 1e-6)) };
}

/** Desenha no canvas os blocos de um provedor; devolve se algum carregou (os que faltam ficam sem desenho) */
export async function desenharBase(canvas, vista, provedor) {
    const source = fonte(provedor);
    const mapa = criarMapa(canvas, canvas.width, canvas.height, vista, 1, [new TileLayer({ source, useInterimTilesOnError: false })]);
    let bons = 0;
    // sem o rendercomplete, que depende da animação da página e não chega com a aba em segundo plano
    await new Promise(pronto => {
        let pendentes = 0;
        const fim = () => { if (!--pendentes) pronto(); };
        source.on('tileloadstart', () => { pendentes++; });
        source.on('tileloadend', () => { bons++; fim(); });
        source.on('tileloaderror', fim);
        setTimeout(pronto, PRAZO);
        mapa.renderSync();
    });
    mapa.renderSync();
    mapa.setTarget(null);
    return bons > 0;
}

/**
 * Prepara feições para o desenho em `ctx`, na origem e na escala atuais dele; W e H: tamanho do mapa; densidade: pixels do canvas por
 * pixel do mapa. A função devolvida desenha uma vista e pode ser repetida; fim() solta a memória.
 */
function pintorDeFeicoes(W, H, densidade, features) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * densidade); canvas.height = Math.round(H * densidade);
    const mapa = criarMapa(canvas, W, H, { lat: 0, lon: 0, z: 0 }, densidade, [new VectorLayer({ source: new VectorSource({ features }), renderBuffer: 400 })]);
    const pintar = (ctx, vista) => {
        mapa.setView(criarVista(vista));
        mapa.renderSync();
        ctx.drawImage(canvas, 0, 0, W, H);
    };
    pintar.fim = () => { mapa.setTarget(null); mapa.dispose(); };
    return pintar;
}

const larguraTraco = (W) => Math.max(2, W * TRACO_PADRAO);

/** Contorno do rótulo de um ponto: o do símbolo ou, com o símbolo de uma cor só, o branco ou o preto que contrasta com ela */
function contornoDoRotulo({ stroke, fillPonto }) {
    if (stroke !== fillPonto) return stroke;
    const n = parseInt(fillPonto.slice(1), 16);
    return (n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114 > 150 ? '#000000' : '#ffffff';
}

/**
 * Camadas carregadas, da de baixo para a de cima ([{ features, tipo, estilo }]); nos pontos, o nome ao lado, por cima de tudo.
 * mm: largura, em mm, que o mapa de W px tem na página (as medidas do estilo são em mm)
 */
export function pintorDeCamadas(camadas, W, H, mm, colors, densidade = 1) {
    const k = W / mm;
    return pintorDeFeicoes(W, H, densidade, camadas.flatMap(({ features, tipo, estilo }, i) => {
        const e = resolverEstilo(estilo, tipo, colors, larguraTraco(W) / k), r = e.tamanho * k * 1.3;
        const area = new Style({ zIndex: i, fill: tipo === 'poligono' && e.preenche ? new Fill({ color: e.fill }) : undefined, stroke: new Stroke(tracoCanvas(e, k)) });
        const simbolo = new Style({ zIndex: i, renderer: ([x, y], { context, pixelRatio }) => desenharPonto(context, x, y, e, k * pixelRatio) });
        const nome = (text) => new Style({ zIndex: camadas.length, text: new Text({ text, font: `bold ${Math.max(10, Math.round(W * 0.011))}px sans-serif`, textAlign: 'left', textBaseline: 'middle', offsetX: r + 4,
            fill: new Fill({ color: e.fillPonto }), stroke: new Stroke({ color: contornoDoRotulo(e), width: 3 }) }) });
        return features.map(f => {
            const o = new Feature(f.kind === 'poly' ? new Polygon(f.rings.map(a => [...a, a[0]].map(ponto))) : f.kind === 'line' ? new LineString(f.coords.map(ponto)) : new Point(ponto(f.c)));
            o.setStyle(f.kind === 'point' ? [simbolo, ...(f.name ? [nome(f.name)] : [])] : area);
            return o;
        });
    }));
}

/** Retângulos dos mapas de seção, com o nome da seção no canto */
export function pintorDeQuadros(quadros, W, H, colors) {
    const lw = larguraTraco(W), cor = colors.overlay.line;
    const area = new Style({ fill: new Fill({ color: colors.overlay.fill }), stroke: new Stroke({ color: cor, width: lw }) });
    return pintorDeFeicoes(W, H, 1, quadros.map(q => {
        const [oeste, norte] = ponto(q.nw), [leste, sul] = ponto(q.se), o = new Feature(fromExtent([oeste, sul, leste, norte]));
        o.setStyle([area, ...(q.title ? [new Style({ geometry: new Point([oeste, norte]), text: new Text({ text: q.title, font: `bold ${Math.max(12, Math.round(W * 0.016))}px sans-serif`,
            textAlign: 'left', textBaseline: 'top', offsetX: lw * 3, offsetY: lw * 3, fill: new Fill({ color: cor }), stroke: new Stroke({ color: corDeContraste(colors), width: 4 }) }) })] : [])]);
        return o;
    }));
}

/**
 * Mapa base interativo em `alvo`, de W × H px (o alvo pode estar reduzido por transform ou zoom do CSS). aoDesenhar(vista) é chamado a
 * cada quadro desenhado.
 */
export function abrirMapaInterativo(alvo, W, H, vista, provedor, aoDesenhar) {
    const mapa = criarMapa(alvo, W, H, vista, 1, [new TileLayer({ source: fonte(provedor) })]), view = mapa.getView();
    view.setMinZoom(3); view.setMaxZoom(19);
    const zooms = [new MouseWheelZoom(), new PinchZoom()];
    zooms.forEach(i => mapa.addInteraction(i));
    const ler = () => { const [lon, lat] = toLonLat(view.getCenter()); return { lat, lon, z: view.getZoom() }; };
    const mover = (dx, dy) => { const r = view.getResolution(), [x, y] = view.getCenter(); view.setCenter([x - dx * r, y + dy * r]); };
    // arraste próprio: o DragPan do OpenLayers mede em pixels da tela e, com o alvo reduzido, o mapa ficaria para trás do dedo
    let mao = true, ultimo = null;
    mapa.on('pointerdrag', (e) => {
        const p = mao && e.activePointers.length === 1 ? e.pixel : null;
        if (p && ultimo) mover(p[0] - ultimo[0], p[1] - ultimo[1]);
        ultimo = p;
    });
    mapa.on('pointerdown', (e) => { ultimo = e.pixel; });
    mapa.on('postrender', () => aoDesenhar(ler()));
    return {
        ler, mover,
        mao(ligada) { mao = ligada; zooms.forEach(i => i.setActive(ligada)); },
        aproximar(passo) { view.animate({ zoom: view.getZoom() + passo, duration: 150 }); },
        irPara(v) { view.cancelAnimations(); view.setCenter(ponto([v.lat, v.lon])); view.setZoom(v.z); },
        fechar() { mapa.setTarget(null); mapa.dispose(); }
    };
}

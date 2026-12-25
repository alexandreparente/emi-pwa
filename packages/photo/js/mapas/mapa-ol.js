import { createXYZ, Feature, Fill, fromExtent, fromLonLat, ImageTile, LineString, Map as MapaOl, MouseWheelZoom, PinchZoom, Point, Polygon, RegularShape, Stroke, Style, Text, TileLayer, toLonLat, VectorLayer, VectorSource, View } from '../../vendor/ol/ol.min.js';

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

/** Cor de contraste dos rótulos e contornos */
const contraste = ({ marker, overlay }) => (overlay.line.toLowerCase() === marker.stroke.toLowerCase() ? marker.fill : marker.stroke);
const larguraTraco = (W) => Math.max(2, W * 0.0035);

/** Camadas carregadas: polígonos e linhas; pontos como losango, com o nome ao lado */
export function pintorDeCamadas(feicoes, W, H, colors, densidade = 1) {
    const lw = larguraTraco(W), cor = colors.overlay.line, alt = contraste(colors), r = lw * 2.4;
    const area = new Style({ fill: new Fill({ color: colors.overlay.fill }), stroke: new Stroke({ color: cor, width: lw }) });
    const simbolo = new RegularShape({ points: 4, radius: r, fill: new Fill({ color: cor }), stroke: new Stroke({ color: alt, width: lw * 0.7 }) });
    const nome = (text) => text && new Text({ text, font: `bold ${Math.max(10, Math.round(W * 0.011))}px sans-serif`, textAlign: 'left', textBaseline: 'middle', offsetX: r + 4,
        fill: new Fill({ color: cor }), stroke: new Stroke({ color: alt, width: 3 }) });
    return pintorDeFeicoes(W, H, densidade, feicoes.map(f => {
        const o = new Feature(f.kind === 'poly' ? new Polygon(f.rings.map(a => [...a, a[0]].map(ponto))) : f.kind === 'line' ? new LineString(f.coords.map(ponto)) : new Point(ponto(f.c)));
        o.setStyle(f.kind === 'point' ? new Style({ image: simbolo, text: nome(f.name) || undefined }) : area);
        return o;
    }));
}

/** Retângulos dos mapas de seção, com o nome da seção no canto */
export function pintorDeQuadros(quadros, W, H, colors) {
    const lw = larguraTraco(W), cor = colors.overlay.line;
    const area = new Style({ fill: new Fill({ color: colors.overlay.fill }), stroke: new Stroke({ color: cor, width: lw }) });
    return pintorDeFeicoes(W, H, 1, quadros.map(q => {
        const [oeste, norte] = ponto(q.nw), [leste, sul] = ponto(q.se), o = new Feature(fromExtent([oeste, sul, leste, norte]));
        o.setStyle([area, ...(q.title ? [new Style({ geometry: new Point([oeste, norte]), text: new Text({ text: q.title, font: `bold ${Math.max(12, Math.round(W * 0.016))}px sans-serif`,
            textAlign: 'left', textBaseline: 'top', offsetX: lw * 3, offsetY: lw * 3, fill: new Fill({ color: cor }), stroke: new Stroke({ color: contraste(colors), width: 4 }) }) })] : [])]);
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

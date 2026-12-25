import { createXYZ, Feature, Fill, fromExtent, fromLonLat, ImageTile, LineString, Map as MapaOl, Point, Polygon, RegularShape, Stroke, Style, Text, TileLayer, VectorLayer, VectorSource, View } from '../../vendor/ol/ol.min.js';

/**
 * Desenho dos mapas do relatório pelo OpenLayers, num canvas: os blocos do mapa base, as camadas carregadas e os retângulos dos mapas de seção.
 * `vista` = { cx, cy, z }: o centro, em pixels do mundo (nucleo/geo/geo.js), e o zoom, que pode ser fracionário.
 */
const PRAZO = 10000;
const grade = createXYZ({ tileSize: 256, maxZoom: 19 });
const [OESTE, , , NORTE] = grade.getExtent();
const ponto = ([lat, lon]) => fromLonLat([lon, lat]);

function criarMapa(canvas, vista, densidade, layers) {
    const resolution = grade.getResolution(0) / 2 ** vista.z;
    const mapa = new MapaOl({ target: canvas, controls: [], interactions: [], pixelRatio: densidade, maxTilesLoading: Infinity, layers,
        view: new View({ center: [OESTE + vista.cx * resolution, NORTE - vista.cy * resolution], resolution, multiWorld: true, showFullExtent: true }) });
    mapa.setSize([canvas.width / densidade, canvas.height / densidade]);
    return mapa;
}

/** Desenha no canvas os blocos de um provedor; devolve se algum carregou (os que faltam ficam sem desenho) */
export async function desenharBase(canvas, vista, provedor) {
    const source = new ImageTile({ url: (z, x, y) => provedor.url(z, x, y), crossOrigin: 'anonymous', maxZoom: 19, zDirection: -1, transition: 0 });
    const mapa = criarMapa(canvas, vista, 1, [new TileLayer({ source, useInterimTilesOnError: false })]);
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

/** Desenha feições sobre o mapa em `ctx`, na origem e na escala atuais dele; W e H: tamanho do mapa; densidade: pixels do canvas por pixel do mapa */
function desenharFeicoes(ctx, vista, W, H, densidade, features) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * densidade); canvas.height = Math.round(H * densidade);
    const mapa = criarMapa(canvas, vista, densidade, [new VectorLayer({ source: new VectorSource({ features }), renderBuffer: 400 })]);
    mapa.renderSync();
    mapa.setTarget(null);
    ctx.drawImage(canvas, 0, 0, W, H);
}

/** Cor de contraste dos rótulos e contornos */
const contraste = ({ marker, overlay }) => (overlay.line.toLowerCase() === marker.stroke.toLowerCase() ? marker.fill : marker.stroke);
const larguraTraco = (W) => Math.max(2, W * 0.0035);

/** Camadas carregadas: polígonos e linhas; pontos como losango, com o nome ao lado */
export function desenharCamadas(ctx, feicoes, vista, W, H, colors, densidade = 1) {
    const lw = larguraTraco(W), cor = colors.overlay.line, alt = contraste(colors), r = lw * 2.4;
    const area = new Style({ fill: new Fill({ color: colors.overlay.fill }), stroke: new Stroke({ color: cor, width: lw }) });
    const simbolo = new RegularShape({ points: 4, radius: r, fill: new Fill({ color: cor }), stroke: new Stroke({ color: alt, width: lw * 0.7 }) });
    const nome = (text) => text && new Text({ text, font: `bold ${Math.max(10, Math.round(W * 0.011))}px sans-serif`, textAlign: 'left', textBaseline: 'middle', offsetX: r + 4,
        fill: new Fill({ color: cor }), stroke: new Stroke({ color: alt, width: 3 }) });
    desenharFeicoes(ctx, vista, W, H, densidade, feicoes.map(f => {
        const o = new Feature(f.kind === 'poly' ? new Polygon(f.rings.map(a => [...a, a[0]].map(ponto))) : f.kind === 'line' ? new LineString(f.coords.map(ponto)) : new Point(ponto(f.c)));
        o.setStyle(f.kind === 'point' ? new Style({ image: simbolo, text: nome(f.name) || undefined }) : area);
        return o;
    }));
}

/** Retângulos dos mapas de seção, com o nome da seção no canto */
export function desenharQuadros(ctx, quadros, vista, W, H, colors) {
    const lw = larguraTraco(W), cor = colors.overlay.line;
    const area = new Style({ fill: new Fill({ color: colors.overlay.fill }), stroke: new Stroke({ color: cor, width: lw }) });
    desenharFeicoes(ctx, vista, W, H, 1, quadros.map(q => {
        const [oeste, norte] = ponto(q.nw), [leste, sul] = ponto(q.se), o = new Feature(fromExtent([oeste, sul, leste, norte]));
        o.setStyle([area, ...(q.title ? [new Style({ geometry: new Point([oeste, norte]), text: new Text({ text: q.title, font: `bold ${Math.max(12, Math.round(W * 0.016))}px sans-serif`,
            textAlign: 'left', textBaseline: 'top', offsetX: lw * 3, offsetY: lw * 3, fill: new Fill({ color: cor }), stroke: new Stroke({ color: contraste(colors), width: 4 }) }) })] : [])]);
        return o;
    }));
}

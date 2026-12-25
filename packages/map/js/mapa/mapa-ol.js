import { desenharPonto } from '#nucleo/vector/estilo-canvas.js';
import { Attribution, CircleStyle, DoubleClickZoom, Feature, Fill, GeoJSON, Map as Mapa, Overlay, Stroke, Style, VectorLayer, VectorSource, View, boundingExtent, createEmpty, extend, fromLonLat, interacoesPadrao, isEmpty, toLonLat, transformExtent } from '../../vendor/ol/ol.min.js';

/**
 * O mapa que o main.js entrega às seções: o Map do OpenLayers (ol) e a cola que todas usam, em longitude e latitude. As seções
 * não calculam projeção nem posição na tela; o que é próprio de uma delas (desenho, aderência, blocos de imagem) ela pede ao OpenLayers.
 *   ol, elemento                      o Map do OpenLayers e o elemento #mapa
 *   zoom(), aproximar(±1), centrar([lat, lon], zoom), enquadrar([oeste, sul, leste, norte], { padding, maxZoom })
 *   limites(folga)                    a área visível, [oeste, sul, leste, norte], com folga (fração do lado)
 *   limitesDe(feições GeoJSON)        a caixa delas, ou null
 *   tela([lon, lat]) → { x, y }       posição no mapa (px); emGraus(coordenada do mapa) → [lon, lat]
 *   camada({ nome, z, estilo })           camada vetorial nova, já no mapa; as feições vão em camada.getSource()
 *   ler(geometria GeoJSON, dados), escrever(feição)   feição do mapa a partir da geometria, com `dados` nela; e a volta (9 casas)
 *   estilo({ color, weight, dashArray, lineCap, fillColor, fillOpacity, radius, borda, opacity, opacidadePonto, ponto })   Style (borda: o contorno do ponto; opacity: do traço; opacidadePonto: de dentro do ponto; ponto: o
 *                                     símbolo, #nucleo/vector/estilo-camada.js; fora o círculo, vem uma lista de dois Style)
 *   marca([lon, lat], html, classe)   elemento HTML (um só, com o que contém) preso ao ponto, sem receber o toque; tirarMarca(marca)
 *   ao(evento, fn)                    'toque', 'contexto' ({ pixel, lonlat, original }), 'arrasto' (o usuário move o mapa), 'moveend', 'movestart'
 * Zoom inteiro, como os ladrilhos, e sem girar.
 */
const formato = new GeoJSON({ dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' });
/** Toque longo no Safari do iPhone, que não manda 'contextmenu' (ms e px) */
const TOQUE_LONGO = 600, PARADO = 10;

const comAlfa = (cor, alfa) => { const n = parseInt(cor.slice(1), 16); return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alfa})`; };

export function criarMapaOl(alvo) {
    const elemento = document.getElementById(alvo);
    elemento.tabIndex = 0;   // com o foco no mapa, as setas o movem e + e - mudam o zoom
    const ol = new Mapa({
        target: elemento,
        controls: [new Attribution({ collapsible: false })],
        interactions: interacoesPadrao({ altShiftDragRotate: false, pinchRotate: false }),
        view: new View({ center: [0, 0], zoom: 3, maxZoom: 22, constrainResolution: true, enableRotation: false }),
        moveTolerance: 3,   // o dedo treme: até 3 px ainda é toque, e não arrasto
    });
    const vista = ol.getView();
    const tamanho = () => ol.getSize() || [elemento.clientWidth, elemento.clientHeight];

    const mapa = {
        ol, elemento,
        zoom: () => vista.getZoom(),
        aproximar: (d) => vista.animate({ zoom: vista.getConstrainedZoom(vista.getZoom() + d), duration: 200 }),
        centrar([lat, lon], zoom = vista.getZoom()) { vista.cancelAnimations(); vista.setCenter(fromLonLat([lon, lat])); vista.setZoom(zoom); },
        enquadrar(limites, { padding = 0, maxZoom } = {}) {
            vista.cancelAnimations();
            ol.updateSize();
            vista.fit(transformExtent(limites, 'EPSG:4326', 'EPSG:3857'), { padding: Array.isArray(padding) ? padding : Array(4).fill(padding), maxZoom });
        },
        limites(folga = 0) {
            const [o, s, l, n] = transformExtent(vista.calculateExtent(tamanho()), 'EPSG:3857', 'EPSG:4326'), dx = (l - o) * folga, dy = (n - s) * folga;
            return [o - dx, s - dy, l + dx, n + dy];
        },
        limitesDe(feicoes) {
            const caixa = createEmpty();
            feicoes.forEach(f => extend(caixa, formato.readGeometry(f.geometry, { featureProjection: 'EPSG:4326' }).getExtent()));
            return isEmpty(caixa) ? null : caixa;
        },
        caixaDe: (pontos) => (pontos.length ? boundingExtent(pontos) : null),
        // pela vista, e não pelo último quadro desenhado: vale também logo depois de mover o mapa
        tela(lonlat) {
            const [x, y] = fromLonLat(lonlat), [cx, cy] = vista.getCenter(), r = vista.getResolution(), [w, h] = tamanho();
            return { x: (x - cx) / r + w / 2, y: (cy - y) / r + h / 2 };
        },
        tamanho: () => { const [x, y] = tamanho(); return { x, y }; },
        emGraus: (c) => toLonLat(c),
        coordenada: (lonlat) => fromLonLat(lonlat),
        camada({ nome, z, estilo }) {
            const c = new VectorLayer({ source: new VectorSource(), style: estilo, zIndex: z, properties: { nome }, updateWhileInteracting: true, updateWhileAnimating: true });
            ol.addLayer(c);
            return c;
        },
        ler(geometria, dados = {}) {
            const f = new Feature({ geometry: formato.readGeometry(geometria) });
            Object.entries(dados).forEach(([k, v]) => f.set(k, v, true));
            return f;
        },
        escrever: (geometria) => formato.writeGeometryObject(geometria, { decimals: 9 }),
        estilo({ color, weight = 0, dashArray, lineCap = 'round', fillColor = color, fillOpacity = 0, radius = 0, borda = color, opacity = 1, opacidadePonto = 0.85, ponto = 'circulo' }) {
            const linha = (cor, tracejado) => (weight ? new Stroke({ color: comAlfa(cor, opacity), width: weight, lineCap, lineJoin: 'round', lineDash: tracejado && dashArray ? dashArray.split(' ').map(Number) : undefined }) : undefined);
            const simbolo = radius && ponto !== 'circulo' && new Style({
                geometry: (f) => (/Point/.test(f.getGeometry().getType()) ? f.getGeometry() : undefined),
                renderer: (px, { context, pixelRatio }) => (Array.isArray(px[0]) ? px : [px]).forEach(([x, y]) => desenharPonto(context, x, y, { ponto, tamanho: radius, larguraPonto: weight, stroke: comAlfa(borda, opacity), fillPonto: comAlfa(fillColor, opacidadePonto) }, pixelRatio)),
            });
            const estilo = new Style({
                stroke: linha(color, true), fill: fillOpacity === null ? undefined : new Fill({ color: comAlfa(fillColor, fillOpacity) }),
                image: radius && !simbolo ? new CircleStyle({ radius, stroke: linha(borda, false), fill: new Fill({ color: comAlfa(fillColor, opacidadePonto) }) }) : undefined,
            });
            return simbolo ? [estilo, simbolo] : estilo;
        },
        marca(lonlat, html, classe) {
            const t = document.createElement('template');
            t.innerHTML = html;
            const el = t.content.firstElementChild;
            const o = new Overlay({ element: el, position: fromLonLat(lonlat), stopEvent: false, className: classe, insertFirst: false });
            el.parentElement.style.pointerEvents = 'none';
            ol.addOverlay(o);
            return o;
        },
        tirarMarca: (o) => ol.removeOverlay(o),
        /** Toque duplo e dois toques seguidos em pontos diferentes são o mesmo para o OpenLayers: quem espera toques seguidos o desliga */
        duploToqueAproxima(sim) { ol.getInteractions().forEach(i => { if (i instanceof DoubleClickZoom) i.setActive(sim); }); },
        ao(evento, fn) {
            if (evento === 'toque') ol.on('click', (e) => fn({ pixel: e.pixel, coordenada: e.coordinate, lonlat: toLonLat(e.coordinate) }));
            else if (evento === 'contexto') aoContexto(fn);
            // com um só dedo ou o mouse, e só quando é o mapa que se move (e não um vértice)
            else if (evento === 'arrasto') ol.on('pointerdrag', (e) => { if (vista.getInteracting() && (e.activePointers || [1]).length === 1) fn(); });
            else ol.on(evento, fn);
        },
    };

    function aoContexto(fn) {
        const avisar = (e) => { const c = ol.getEventCoordinate(e); if (c) fn({ pixel: ol.getEventPixel(e), lonlat: toLonLat(c), original: e }); };
        const area = ol.getViewport();
        area.addEventListener('contextmenu', (e) => { e.preventDefault(); avisar(e); });
        if (!/iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return;
        let espera = 0, inicio = null;
        const parar = () => { clearTimeout(espera); inicio = null; };
        area.addEventListener('pointerdown', (e) => {
            parar();
            if (!e.isPrimary || e.pointerType !== 'touch') return;
            inicio = e;
            espera = setTimeout(() => avisar(inicio), TOQUE_LONGO);
        });
        area.addEventListener('pointermove', (e) => { if (inicio && Math.hypot(e.clientX - inicio.clientX, e.clientY - inicio.clientY) > PARADO) parar(); });
        ['pointerup', 'pointercancel'].forEach(t => area.addEventListener(t, parar));
    }
    return mapa;
}

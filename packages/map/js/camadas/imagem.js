import { abrirTiff, lerRecorte } from '#nucleo/raster/cog.js';
import { DEF_GEO, DEF_MERCATOR, defDaImagem } from '#nucleo/raster/crs.js';
import { warpMalha } from '#nucleo/raster/warp.js';
import { lerGeoPdf, transformacao } from '../nucleo/geopdf/georref.js';
import { carregarPdfLib } from '#plataforma/catalogos/pdf-lib.js';
import { abrirPdf, carregarPdfJs } from '../catalogos/pdfjs.js';
import { lerMbtiles } from '../nucleo/mbtiles.js';

/**
 * Camadas de imagem do EMIMap: MBTiles de imagem (os ladrilhos prontos, nucleo/mbtiles.js, num TileLayer do Leaflet, que
 * amplia o ladrilho do maior zoom acima dele), GeoTIFF/COG (geotiff.js) e GeoPDF (georreferência pela pdf-lib, desenho pelo PDF.js), postas
 * sobre o mapa base como uma camada de blocos do Leaflet (GridLayer). Cada bloco é desenhado sob demanda, na resolução do
 * zoom: do GeoTIFF sai só o trecho do nível (overview) que basta; do PDF, só o pedaço da página que cai no bloco, desenhado
 * na escala certa (nítido ao aproximar, sem guardar a página inteira em alta resolução). Os dois são reprojetados para o
 * Web Mercator do mapa pela malha esparsa (nucleo/raster/warp.js, proj4). O GeoPDF mostra a folha inteira (margens, legenda),
 * posta e girada pela georreferência do quadro escolhido, ou só o quadro do mapa (recorte).
 *
 *   await lerQuadrosPdf(blob)                 → { quadros, paginas, terrago } (nucleo/geopdf/georref.js)
 *   await abrirFonte(blob, imagem)            → fonte { limites(recorte) → L.LatLngBounds, recorte, desenharBloco(…) }
 *   criarCamadaImagem(fonte, { pane, opacity }) → L.GridLayer (no MBTiles, a camada da própria fonte)
 * `imagem` = { formato: 'pdf' | 'tif' | 'mbtiles', quadro (índice em quadros), recorte: 'folha' | 'mapa' }.
 * Bibliotecas globais: L (Leaflet), proj4, jsts, GeoTIFF; PDFLib e pdfjsLib são carregadas na primeira vez.
 */
const TAM = 256;
/** Lado máximo (px) do pedaço da página desenhado para um bloco: limita a memória no celular */
const MAX_REGIAO = 2048;
const telaDensa = () => Math.min(2, globalThis.devicePixelRatio || 1);
/** Nome do sistema de coordenadas: o do WKT (PROJCS["nome", …]), o código EPSG, ou latitude e longitude */
/** Retângulo da página [x0, y0, x1, y1] → [x0, y0, x1, y1] em px da vista (PDF.js 6 só converte pontos) */
function retanguloNaVista(vp, [x0, y0, x1, y1]) {
    const [a, b] = vp.convertToViewportPoint(x0, y0), [c, d] = vp.convertToViewportPoint(x1, y1);
    return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
}

export async function lerQuadrosPdf(blob) {
    const PDFLib = await carregarPdfLib();
    return lerGeoPdf(PDFLib, new Uint8Array(await blob.arrayBuffer()));
}

/** Caixa (lat/lon) de um contorno dado por pontos de borda */
function caixa(pontosLonLat) {
    const ok = pontosLonLat.filter(([lon, lat]) => isFinite(lon) && isFinite(lat));
    return L.latLngBounds(ok.map(([lon, lat]) => [lat, lon]));
}

/** Pontos ao longo das bordas de um retângulo [x0, y0, x1, y1] (para a caixa seguir a reprojeção) */
function bordas([x0, y0, x1, y1], n = 8) {
    const p = [];
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + t * (x1 - x0), y = y0 + t * (y1 - y0); p.push([x, y0], [x, y1], [x0, y], [x1, y]); }
    return p;
}

async function fonteTif(blob) {
    const tiff = await abrirTiff(blob);
    const base = await tiff.getImage(0);
    const def = defDaImagem({}, base.getGeoKeys() || {});
    const conv = proj4(def, DEF_GEO);
    const limites = caixa(bordas(base.getBoundingBox()).map(p => conv.forward(p)));
    return {
        formato: 'tif', limites: () => limites,
        async desenharBloco(bb, w, h) {
            try {
                const r = await lerRecorte({ tiff, fonte: blob, quadro: { x0: bb[0], y0: bb[1], x1: bb[2], y1: bb[3] }, defDestino: DEF_MERCATOR, dw: w, dh: h, maxPx: MAX_REGIAO });
                return new ImageData(r.rgba, w, h);
            } catch (e) { if (e.foraDaArea) return null; throw e; }
        },
    };
}

async function fontePdf(blob, imagem) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const info = await lerGeoPdf(await carregarPdfLib(), bytes.slice());
    const q = info.quadros[imagem.quadro || 0];
    if (!q) throw new Error('o quadro georreferenciado do PDF não foi encontrado');
    const t = transformacao(q, proj4, jsts);
    const doc = await abrirPdf(await carregarPdfJs(), bytes);
    const pagina = await doc.getPage(q.pagina + 1);
    const vp1 = pagina.getViewport({ scale: 1 });   // já com a rotação da página (/Rotate)
    const merc = proj4(DEF_MERCATOR, DEF_GEO);
    /** Web Mercator (m) → ponto da página → pixel da página na escala 1 */
    const paraPx = (e, n) => vp1.convertToViewportPoint(...t.daTerreno(merc.forward([e, n])));
    const retangulo = (recorte) => (recorte === 'mapa' ? q.bbox : pagina.view);
    let fila = Promise.resolve();   // um desenho do PDF.js por vez

    const fonte = {
        formato: 'pdf', quadro: q, recorte: imagem.recorte === 'mapa' ? 'mapa' : 'folha',
        limites: (recorte = fonte.recorte) => caixa(bordas(retangulo(recorte)).map(p => t.paraTerreno(p))),
        desenharBloco(bb, w, h, vivo = () => true) {
            const job = fila.then(() => (vivo() ? desenhar(bb, w, h, fonte.recorte) : null));
            fila = job.catch(() => {});
            return job;
        },
    };

    async function desenhar(bb, w, h, recorte) {
        // pedaço da página (em px da escala 1) que cobre o bloco, limitado ao retângulo mostrado (folha ou quadro)
        const lim = retanguloNaVista(vp1, retangulo(recorte));
        const pts = bordas(bb, 4).map(([e, n]) => paraPx(e, n));
        const x0 = Math.max(lim[0], Math.min(...pts.map(p => p[0]))), x1 = Math.min(lim[2], Math.max(...pts.map(p => p[0])));
        const y0 = Math.max(lim[1], Math.min(...pts.map(p => p[1]))), y1 = Math.min(lim[3], Math.max(...pts.map(p => p[1])));
        if (!(x1 > x0 && y1 > y0)) return null;
        // escala: um pixel do bloco ≈ um pixel do desenho
        const cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2, a = paraPx(cx, cy), b = paraPx(cx + (bb[2] - bb[0]) / w, cy);
        let s = 1 / Math.max(1e-9, Math.hypot(b[0] - a[0], b[1] - a[1]));
        s = Math.min(s, MAX_REGIAO / (x1 - x0), MAX_REGIAO / (y1 - y0));
        const cw = Math.max(1, Math.ceil((x1 - x0) * s)), ch = Math.max(1, Math.ceil((y1 - y0) * s));
        const vp = pagina.getViewport({ scale: s, offsetX: -x0 * s, offsetY: -y0 * s });
        const canvas = document.createElement('canvas');
        canvas.width = cw; canvas.height = ch;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        await pagina.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
        if (recorte === 'mapa') {   // só o quadro do mapa: apaga o que fica fora dele
            const [qx0, qy0, qx1, qy1] = retanguloNaVista(vp, q.bbox);
            ctx.globalCompositeOperation = 'destination-in';
            ctx.fillRect(qx0, qy0, qx1 - qx0, qy1 - qy0);
        }
        const src = ctx.getImageData(0, 0, cw, ch).data;
        const fwd = (e, n) => { const p = paraPx(e, n); return [p[0] * s - x0 * s, p[1] * s - y0 * s]; };
        return new ImageData(warpMalha(src, cw, ch, { x0: 0, y0: 0, dx: 1, dy: 1 }, bb, w, h, fwd, 8, 'bilinear'), w, h);
    }
    return fonte;
}

/** MBTiles de imagem: os ladrilhos do arquivo, cada um num <img> (URL do blob, liberada ao carregar) */
async function fonteMbtiles(blob) {
    const m = lerMbtiles(await blob.arrayBuffer());
    const [o, s, l, n] = m.limites;
    const limites = L.latLngBounds([s, o], [n, l]);
    return {
        formato: 'mbtiles', limites: () => limites,
        camada({ pane, opacity }) {
            const Camada = L.TileLayer.extend({
                createTile(coords, done) {
                    const img = document.createElement('img');
                    img.alt = '';
                    img.setAttribute('role', 'presentation');
                    const bytes = m.ladrilho(coords.z, coords.x, coords.y);
                    if (!bytes) { setTimeout(() => done(null, img)); return img; }   // fora da área ou do zoom: vazio
                    const u = URL.createObjectURL(new Blob([bytes], { type: m.tipo }));
                    img.onload = () => { URL.revokeObjectURL(u); done(null, img); };
                    img.onerror = () => { URL.revokeObjectURL(u); done(null, img); };
                    img.src = u;
                    return img;
                },
            });
            return new Camada('', { pane, opacity, bounds: limites, minNativeZoom: m.minzoom, maxNativeZoom: m.maxzoom, maxZoom: 24, keepBuffer: 1 });
        },
    };
}

export const abrirFonte = (blob, imagem) => (imagem.formato === 'pdf' ? fontePdf(blob, imagem) : imagem.formato === 'mbtiles' ? fonteMbtiles(blob) : fonteTif(blob));

/** Camada de blocos do Leaflet que pede cada bloco à fonte (em Web Mercator), na densidade da tela */
export function criarCamadaImagem(fonte, { pane, opacity, aoErro = () => {} }) {
    if (fonte.camada) return fonte.camada({ pane, opacity });
    const Grade = L.GridLayer.extend({
        createTile(coords, done) {
            const bloco = L.DomUtil.create('canvas', 'bloco-imagem');
            const k = telaDensa(), tam = this.getTileSize();
            bloco.width = Math.round(tam.x * k); bloco.height = Math.round(tam.y * k);
            const nw = L.CRS.EPSG3857.project(this._map.unproject(coords.scaleBy(tam), coords.z));
            const se = L.CRS.EPSG3857.project(this._map.unproject(coords.add([1, 1]).scaleBy(tam), coords.z));
            fonte.desenharBloco([nw.x, se.y, se.x, nw.y], bloco.width, bloco.height, () => bloco.isConnected)
                .then(img => { if (img) bloco.getContext('2d').putImageData(img, 0, 0); done(null, bloco); })
                .catch(e => { aoErro(e); done(null, bloco); });
            return bloco;
        },
    });
    return new Grade({ pane, opacity, tileSize: TAM, bounds: fonte.limites(), keepBuffer: 1, updateWhenZooming: false, maxZoom: 24 });
}

import { warpMalha, warpBanda } from './warp.js';
import { defDaImagem, defUtm } from './crs.js';

/**
 * Lê de um GeoTIFF/COG (por HTTP Range) só o trecho que cobre a moldura e o reprojeta para o UTM do
 * layout (ou para outro sistema, `defDestino`, como o Web Mercator dos blocos do EMIMap). Usa `GeoTIFF` e `proj4`
 * (vendor/) — injetáveis para teste.
 *
 * @param {object} p
 * @param {string|Blob|ArrayBuffer} p.fonte URL do ativo, arquivo local (File/Blob, lido por trechos) ou ArrayBuffer (testes)
 * @param {{epsg?:number|null, codigo?:string|null}} [p.item]
 * @param {{x0:number,y0:number,x1:number,y1:number}} p.quadro área do mapa em UTM (m), ou no sistema `defDestino`
 * @param {number} p.zona zona UTM
 * @param {boolean} p.sul hemisfério sul
 * @param {string} [p.defDestino] definição proj4 do destino, no lugar do UTM de `zona` e `sul`
 * @param {object} [p.tiff] GeoTIFF já aberto (abrirTiff), para não abrir o arquivo de novo a cada leitura
 * @param {number} p.dw largura de saída (px)
 * @param {number} p.dh altura de saída (px)
 * @param {number} [p.maxPx] lado máximo da janela lida (px); acima disso usa nível mais grosso
 * @param {'vizinho'|'bilinear'|'bicubica'} [p.metodo] interpolação da reamostragem
 * @returns {Promise<{rgba:Uint8ClampedArray, dw:number, dh:number, nivel:number, janela:number[]}>}
 */
export async function lerRecorte(p) {
    const { dw, dh, quadro: q, metodo = 'bilinear', onStatus = () => {} } = p;
    const j = await lerJanela(p);
    onStatus('Reprojetando…');
    const out = warpMalha(j.rgba, j.sw, j.sh, j.gt, [q.x0, q.y0, q.x1, q.y1], dw, dh, j.fwd, 16, metodo);
    return { rgba: out, dw, dh, nivel: j.nivel, janela: j.w };
}

/**
 * O trecho que cobre o quadro, em cores e ainda no sistema da imagem (o EMIMap o reprojeta pelo OpenLayers). Mesmos parâmetros
 * de `lerRecorte`, sem `metodo`.
 * @returns {Promise<{rgba:Uint8ClampedArray, sw:number, sh:number, gt:{x0:number,y0:number,dx:number,dy:number}, fwd:Function, nivel:number, w:number[]}>}
 *   gt: canto superior esquerdo e tamanho do pixel do trecho; fwd(x, y): do sistema do quadro para o da imagem
 */
export async function lerJanela(p) {
    const { onStatus = () => {} } = p;
    const j = await abrirJanela(p);
    const im = j.im, spp = im.getSamplesPerPixel();
    const amostras = spp >= 3 ? [0, 1, 2].concat(spp >= 4 ? [3] : []) : [0];
    onStatus('Baixando pixels (' + j.sw + '×' + j.sh + ')…');
    const ras = await im.readRasters({ window: j.w, samples: amostras, interleave: true });
    return { ...j, rgba: paraRgba(ras, j.sw * j.sh, amostras.length, im.getGDALNoData ? im.getGDALNoData() : null) };
}

/**
 * Uma banda (a primeira amostra do GeoTIFF) como números, já na grade do quadro: as composições e os índices
 * (nucleo/raster/composicao.js) combinam várias destas. Mesmos parâmetros de `lerRecorte`, mais `escala`, `desloc` e
 * `nodata` (do STAC, raster:bands): valor = bruto × escala + desloc. Zero e nodata viram NaN (sem dado).
 * @returns {Promise<{valores:Float32Array, dw:number, dh:number, nivel:number, janela:number[]}>}
 */
export async function lerBanda(p) {
    const { dw, dh, quadro: q, metodo = 'bilinear', escala = 1, desloc = 0, onStatus = () => {} } = p;
    const j = await abrirJanela(p);
    const im = j.im;
    const nodata = p.nodata != null ? p.nodata : (im.getGDALNoData ? im.getGDALNoData() : null);
    onStatus('Baixando banda (' + j.sw + '×' + j.sh + ')…');
    const [ras] = await im.readRasters({ window: j.w, samples: [0] });
    const src = new Float32Array(j.sw * j.sh);
    for (let i = 0; i < src.length; i++) {
        const v = ras[i];
        src[i] = v === 0 || v === nodata || Number.isNaN(v) ? NaN : v * escala + desloc;
    }
    const valores = warpBanda(src, j.sw, j.sh, j.gt, [q.x0, q.y0, q.x1, q.y1], dw, dh, j.fwd, 16, metodo);
    return { valores, dw, dh, nivel: j.nivel, janela: j.w };
}

/**
 * Abre o GeoTIFF e escolhe o nível da pirâmide e a janela que cobrem o quadro: o nível mais grosso cuja resolução
 * ainda atende ao destino e cuja janela cabe em maxPx. Devolve { im, w, sw, sh, gt, fwd, nivel }.
 */
async function abrirJanela({ fonte, tiff: aberto, item = {}, quadro: q, zona, sul, defDestino, dw, dh, maxPx = 4096, GeoTIFF = globalThis.GeoTIFF, proj4 = globalThis.proj4, onStatus = () => {} }) {
    if (!GeoTIFF || !proj4) throw new Error('Bibliotecas geotiff/proj4 não carregadas');
    onStatus('Abrindo imagem…');
    const tiff = aberto || await abrirTiff(fonte, GeoTIFF);
    const n = await tiff.getImageCount();
    const base = await tiff.getImage(0);
    const baseOrigem = base.getOrigin();
    const defSrc = defDaImagem(item, base.getGeoKeys() || {});
    const conv = proj4(defDestino || defUtm(zona, sul), defSrc);
    const fwd = (e, nn) => conv.forward([e, nn]);

    // Caixa do quadro no CRS da imagem (amostrando as bordas)
    const pts = [];
    for (let i = 0; i <= 8; i++) {
        const t = i / 8, e = q.x0 + t * (q.x1 - q.x0), nn = q.y0 + t * (q.y1 - q.y0);
        pts.push(fwd(e, q.y0), fwd(e, q.y1), fwd(q.x0, nn), fwd(q.x1, nn));
    }
    if (pts.some(p => !isFinite(p[0]) || !isFinite(p[1]))) throw new Error('Projeção fora do domínio da imagem');
    const sx0 = Math.min(...pts.map(p => p[0])), sx1 = Math.max(...pts.map(p => p[0]));
    const sy0 = Math.min(...pts.map(p => p[1])), sy1 = Math.max(...pts.map(p => p[1]));
    const alvo = Math.max((sx1 - sx0) / dw, (sy1 - sy0) / dh);   // tamanho do pixel de saída, no CRS da imagem

    const niveis = [];
    for (let i = 0; i < n; i++) {
        const im = i === 0 ? base : await tiff.getImage(i);
        if (i > 0 && !nivelReduzido(im)) continue;
        const res = i === 0 ? base.getResolution() : im.getResolution(base);
        niveis.push({ im, rx: Math.abs(res[0]), ry: Math.abs(res[1]) });
    }
    niveis.sort((a, b) => a.rx - b.rx);
    let esc = 0;
    for (let i = 0; i < niveis.length; i++) { if (niveis[i].rx <= alvo * 1.0001) esc = i; }
    const janelaDe = (nv) => {
        // os níveis reduzidos (overviews) de um COG não têm georreferência própria: a origem é a da imagem base
        const [ox, oy] = baseOrigem, W = nv.im.getWidth(), H = nv.im.getHeight();
        const c0 = Math.floor((sx0 - ox) / nv.rx) - 1, c1 = Math.ceil((sx1 - ox) / nv.rx) + 1;
        const r0 = Math.floor((oy - sy1) / nv.ry) - 1, r1 = Math.ceil((oy - sy0) / nv.ry) + 1;
        const w = [Math.max(0, c0), Math.max(0, r0), Math.min(W, c1), Math.min(H, r1)];
        return { w, ox, oy, vazia: w[2] <= w[0] || w[3] <= w[1] };
    };
    let nv = niveis[esc], j = janelaDe(nv);
    while ((j.w[2] - j.w[0] > maxPx || j.w[3] - j.w[1] > maxPx) && esc < niveis.length - 1) { esc++; nv = niveis[esc]; j = janelaDe(nv); }
    if (j.vazia) throw Object.assign(new Error('A imagem não cobre a área do mapa'), { foraDaArea: true });   // marca lida pelos avisos (nucleo/layout/imagens.js)
    const gt = { x0: j.ox + j.w[0] * nv.rx, y0: j.oy - j.w[1] * nv.ry, dx: nv.rx, dy: -nv.ry };
    return { im: nv.im, w: j.w, sw: j.w[2] - j.w[0], sh: j.w[3] - j.w[1], gt, fwd, nivel: esc };
}

/**
 * A imagem é um nível reduzido (overview) da base, e não outra coisa guardada no mesmo arquivo: a máscara de transparência,
 * que tem o mesmo tamanho do nível, ou outra página. Pelas marcas do TIFF que a geotiff.js lê (o critério do readRasters
 * dela, mais a exclusão das máscaras dos níveis): NewSubfileType com o bit 1 (reduzida) e sem o bit 4 (máscara), ou
 * SubfileType 2. O readRasters não é usado direto porque arredonda a janela para pixels inteiros do nível escolhido e não
 * informa qual foi, e a reprojeção precisa da posição exata.
 */
function nivelReduzido(im) {
    const tipo = im.fileDirectory.getValue('NewSubfileType') || 0;
    return !(tipo & 4) && ((tipo & 1) === 1 || im.fileDirectory.getValue('SubfileType') === 2);
}

/** Abre o GeoTIFF/COG: endereço (lido por trechos, HTTP Range), arquivo local (Blob, também por trechos) ou ArrayBuffer */
export function abrirTiff(fonte, GeoTIFF = globalThis.GeoTIFF) {
    if (typeof fonte === 'string') return GeoTIFF.fromUrl(fonte, { allowFullFile: false });
    return typeof Blob !== 'undefined' && fonte instanceof Blob ? GeoTIFF.fromBlob(fonte) : GeoTIFF.fromArrayBuffer(fonte);
}

/** Banda(s) → RGBA 8 bits. Estica 2–98 % quando a imagem não é de 8 bits; 0 (ou nodata) fica transparente. */
export function paraRgba(ras, npx, k, nodata) {
    const out = new Uint8ClampedArray(npx * 4);
    const is8 = ras instanceof Uint8Array || ras instanceof Uint8ClampedArray;
    let lo = 0, hi = 255;
    if (!is8) {
        const amo = []; const passo = Math.max(1, Math.floor(npx / 20000));
        for (let p = 0; p < npx; p += passo) { const v = ras[p * k]; if (v !== 0 && v !== nodata) amo.push(v); }
        amo.sort((a, b) => a - b);
        if (amo.length) { lo = amo[Math.floor(amo.length * .02)]; hi = amo[Math.floor(amo.length * .98)]; }
        if (hi <= lo) hi = lo + 1;
    }
    const esc = (v) => is8 ? v : Math.max(0, Math.min(255, Math.round((v - lo) * 255 / (hi - lo))));
    for (let p = 0; p < npx; p++) {
        const b = p * k, o = p * 4;
        const r = ras[b], g = k >= 3 ? ras[b + 1] : r, bl = k >= 3 ? ras[b + 2] : r;
        const vazio = (r === 0 && g === 0 && bl === 0) || (nodata != null && r === nodata && g === nodata && bl === nodata);
        out[o] = esc(r); out[o + 1] = esc(g); out[o + 2] = esc(bl);
        out[o + 3] = vazio ? 0 : (k === 4 ? (is8 ? ras[b + 3] : 255) : 255);
    }
    return out;
}

import { DEF_GEO, defEpsg } from '#nucleo/raster/crs.js';
/**
 * Georreferência de um GeoPDF (ISO 32000-2, a de EMILayout, QGIS e GDAL): cada página pode ter em /VP uma ou mais regiões
 * (/BBox, no espaço da página) com /Measure /Subtype /GEO, que liga pontos da região (/LPTS, frações da /BBox) a pontos do
 * terreno (/GPTS, latitude e longitude) no sistema /GCS (/WKT ou /EPSG). O GeoPDF antigo da TerraGo (/LGIDict) não é lido.
 *
 *   lerGeoPdf(PDFLib, bytes)   → { quadros: [{ pagina (0…), nome, bbox: [x0, y0, x1, y1], lpts, gpts, def }], paginas, terrago }
 *   transformacao(quadro, proj4, jsts) → { paraTerreno([x, y] da página) → [lon, lat], daTerreno([lon, lat]) → [x, y] da página }
 *
 * A página e o terreno (no sistema do quadro, ex. UTM) se ligam por uma transformação afim do JSTS (AffineTransformation:
 * aplicar e inverter), com três dos pontos de controle; a conversão para latitude e longitude é do proj4.
 * Exceção à regra 8 (CLAUDE.md, seção 3): os seis coeficientes saem de uma regra de Cramer aqui, e não do
 * AffineTransformationBuilder, porque no JSTS 2.12.1 o Matrix.solve dele não troca o vetor do lado direito quando pivota
 * (as duas formas de swapRows testam a mesma condição) e a transformação sai errada, girada e espelhada.
 * As bibliotecas são recebidas por parâmetro (sem DOM). Lança Error com mensagem para o usuário.
 */

const numeros = (arr) => (arr ? arr.asArray().map(n => n.asNumber()) : null);
const texto = (PDFLib, v) => (v instanceof PDFLib.PDFString || v instanceof PDFLib.PDFHexString ? v.decodeText() : v ? String(v) : '');

/** Definição do sistema do quadro para o proj4: WKT ou EPSG do /GCS; sem /GCS, latitude e longitude */
function definicao(PDFLib, gcs) {
    if (!gcs) return DEF_GEO;
    const N = (k) => PDFLib.PDFName.of(k);
    const wkt = gcs.lookup(N('WKT'));
    if (wkt) return texto(PDFLib, wkt);
    const epsg = gcs.lookup(N('EPSG'));
    if (epsg) return defEpsg(epsg.asNumber()) || 'EPSG:' + epsg.asNumber();
    return DEF_GEO;
}

export async function lerGeoPdf(PDFLib, bytes) {
    const N = (k) => PDFLib.PDFName.of(k);
    let doc;
    try { doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }); }
    catch (e) { throw new Error('o arquivo não é um PDF válido'); }
    const paginas = doc.getPages();
    const quadros = [];
    let terrago = false;
    paginas.forEach((p, pagina) => {
        if (p.node.get(N('LGIDict'))) terrago = true;
        const vp = p.node.lookup(N('VP'));
        if (!(vp instanceof PDFLib.PDFArray)) return;
        for (let i = 0; i < vp.size(); i++) {
            const d = vp.lookup(i);
            if (!(d instanceof PDFLib.PDFDict)) continue;
            const m = d.lookup(N('Measure'));
            if (!(m instanceof PDFLib.PDFDict) || String(m.lookup(N('Subtype'))) !== '/GEO') continue;
            const bbox = numeros(d.lookup(N('BBox'))), gpts = numeros(m.lookup(N('GPTS')));
            const lpts = numeros(m.lookup(N('LPTS'))) || [0, 0, 0, 1, 1, 1, 1, 0];
            if (!bbox || bbox.length !== 4 || !gpts || gpts.length < 6 || lpts.length !== gpts.length) continue;
            const x0 = Math.min(bbox[0], bbox[2]), x1 = Math.max(bbox[0], bbox[2]), y0 = Math.min(bbox[1], bbox[3]), y1 = Math.max(bbox[1], bbox[3]);
            const par = (a) => Array.from({ length: a.length / 2 }, (_, k) => [a[2 * k], a[2 * k + 1]]);
            quadros.push({ pagina, nome: texto(PDFLib, d.lookup(N('Name'))) || `Mapa ${quadros.filter(q => q.pagina === pagina).length + 1}`,
                bbox: [x0, y0, x1, y1], lpts: par(lpts), gpts: par(gpts), def: definicao(PDFLib, m.lookup(N('GCS'))) });
        }
    });
    return { quadros, paginas: paginas.length, terrago };
}

/** Os três pontos de controle mais afastados entre si (o maior triângulo), para a transformação ficar bem condicionada */
function tresPontos(pag) {
    let melhor = [0, 1, 2], area = -1;
    for (let a = 0; a < pag.length; a++) for (let b = a + 1; b < pag.length; b++) for (let c = b + 1; c < pag.length; c++) {
        const s = Math.abs((pag[b][0] - pag[a][0]) * (pag[c][1] - pag[a][1]) - (pag[c][0] - pag[a][0]) * (pag[b][1] - pag[a][1]));
        if (s > area) { area = s; melhor = [a, b, c]; }
    }
    return melhor;
}

/** Transformação afim (JSTS) que leva os três pontos `de` aos três `para`: coeficientes pela regra de Cramer; null se colineares */
function afimDeTres(de, para, jsts) {
    const [[x0, y0], [x1, y1], [x2, y2]] = de;
    const det = x0 * (y1 - y2) - y0 * (x1 - x2) + (x1 * y2 - x2 * y1);
    if (!det || !isFinite(det)) return null;
    // resolve [x y 1]·[m0 m1 m2]ᵀ = v nos três pontos
    const linha = (v0, v1, v2) => [
        (v0 * (y1 - y2) - y0 * (v1 - v2) + (v1 * y2 - v2 * y1)) / det,
        (x0 * (v1 - v2) - v0 * (x1 - x2) + (x1 * v2 - x2 * v1)) / det,
        (x0 * (y1 * v2 - y2 * v1) - y0 * (x1 * v2 - x2 * v1) + v0 * (x1 * y2 - x2 * y1)) / det,
    ];
    const lx = linha(para[0][0], para[1][0], para[2][0]), ly = linha(para[0][1], para[1][1], para[2][1]);
    return new jsts.geom.util.AffineTransformation(lx[0], lx[1], lx[2], ly[0], ly[1], ly[2]);
}

export function transformacao(quadro, proj4, jsts) {
    const [x0, y0, x1, y1] = quadro.bbox;
    const pag = quadro.lpts.map(([u, v]) => [x0 + u * (x1 - x0), y0 + v * (y1 - y0)]);
    let conv;
    try { conv = proj4(DEF_GEO, quadro.def); } catch (e) { throw new Error('sistema de coordenadas do GeoPDF não reconhecido'); }
    const ter = quadro.gpts.map(([lat, lon]) => conv.forward([lon, lat]));
    const [a, b, c] = tresPontos(pag);
    const t = afimDeTres([pag[a], pag[b], pag[c]], [ter[a], ter[b], ter[c]], jsts);
    if (!t) throw new Error('os pontos de controle do GeoPDF não formam um quadro');
    const inv = t.getInverse();
    const aplicar = (tr, [x, y]) => { const d = new jsts.geom.Coordinate(); tr.transform(new jsts.geom.Coordinate(x, y), d); return [d.x, d.y]; };
    return {
        paraTerreno: (p) => conv.inverse(aplicar(t, p)),
        daTerreno: (ll) => aplicar(inv, conv.forward(ll)),
        /** só a parte da transformação afim (página → sistema do quadro), e o conversor do proj4 */
        afim: { direta: (p) => aplicar(t, p), inversa: (p) => aplicar(inv, p) },
        conv,
    };
}

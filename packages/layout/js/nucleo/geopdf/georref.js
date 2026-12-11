import { pageDims, mapaPrincipal } from '../layout/model.js';
import { tabelaGeometria, paginarTabelas } from '../layout/blocos-geom.js';
import { fromUtm } from '#nucleo/geo/utm.js';
import { lerPlanoDoPdf } from './pdf-leitura.js';

/**
 * GeoPDF (ISO 32000, dicionários /VP e /Measure /GEO): cada bloco Mapa com "Georreferenciar" ligado vira uma região da
 * página (/BBox) ligada ao terreno por quatro pontos de controle (os cantos do quadro, em latitude e longitude), no sistema
 * UTM SIRGAS 2000 da zona do layout. O mapa principal do modelo é sempre georreferenciado e vem primeiro ("Mapa 1").
 *
 *   planoGeorref(modelo, doc) → plano     na impressão: o que gravar nas marcas de dados (geopdf-dados.js)
 *   georreferenciarPdf(PDFLib, bytes)     depois: lê o plano das marcas do PDF impresso, confere a impressão e grava a georreferência
 *
 * O PDF impresso basta: não é preciso o arquivo de definições.
 */
const PT_MM = 72 / 25.4;

/** Sistema de coordenadas (SIRGAS 2000 / UTM) da zona: nome, código EPSG (quando existe) e WKT */
export function sistemaUtm(zona, sul) {
    const epsg = sul ? (zona >= 18 && zona <= 25 ? 31978 + zona - 18 : 0) : (zona >= 11 && zona <= 22 ? 31965 + zona - 11 : 0);
    const nome = `SIRGAS 2000 / UTM zone ${zona}${sul ? 'S' : 'N'}`;
    const wkt = `PROJCS["${nome}",GEOGCS["SIRGAS 2000",DATUM["Sistema_de_Referencia_Geocentrico_para_las_AmericaS_2000",SPHEROID["GRS 1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",${zona * 6 - 183}],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",${sul ? 10000000 : 0}],UNIT["metre",1]${epsg ? `,AUTHORITY["EPSG","${epsg}"]` : ''}]`;
    return { nome, epsg, wkt };
}

/**
 * O que o layout pede para georreferenciar, a partir do documento calculado para a tela (`state.doc`): papel, total de
 * páginas e, por bloco Mapa com "Georreferenciar" ligado (o principal sempre, e em primeiro), a página, o retângulo do
 * quadro (mm, origem no canto superior esquerdo) e o quadro no terreno (UTM, m). `null` sem documento (nenhuma camada carregada).
 */
export function planoGeorref(modelo, doc) {
    if (!modelo || !doc) return null;
    const ids = ['principal', ...(modelo.paginas || []).map(p => p.id)];
    let total = ids.length;
    (modelo.blocos || []).forEach(b => {
        if (b.tipo !== 'tabela' || !modelo.tabela || !doc.linhas.length) return;
        const g = tabelaGeometria(modelo, b);
        total += paginarTabelas(doc.tabelas, g.porColuna, g.colunas).length;
    });
    const mapas = [], principal = mapaPrincipal(modelo);
    const blocos = (modelo.blocos || []).filter(b => b.tipo === 'mapa' && (b === principal || !(b.props && b.props.georref === false)));
    // o principal primeiro; os demais na ordem da lista de blocos
    [...blocos.filter(b => b === principal), ...blocos.filter(b => b !== principal)].forEach(b => {
        const fr = doc.molduras.find(m => m.id === b.id), pagina = ids.indexOf(b.pagina || 'principal');
        if (!fr || pagina < 0) return;
        const { x0, x1, y0, y1 } = fr.quadro;
        mapas.push({ pagina, retangulo: { x: b.x + fr.margem, y: b.y + fr.margem, w: fr.mapW, h: fr.mapH }, quadro: { x0, x1, y0, y1 } });
    });
    return { dims: pageDims(modelo.pagina), total, mapas, zona: doc.zone, sul: doc.south };
}

/** Acrescenta à página os dicionários /VP (uma região por mapa; `numero` dá o nome "Mapa n") */
function gravarRegioes(PDFLib, pdf, pagina, mapas, plano) {
    const { PDFName, PDFString } = PDFLib, ctx = pdf.context, h = pagina.getMediaBox().height;
    const sis = sistemaUtm(plano.zona, plano.sul);
    const gcs = { Type: 'PROJCS', WKT: PDFString.of(sis.wkt) };
    if (sis.epsg) gcs.EPSG = sis.epsg;
    const num = (v) => +v.toFixed(6);
    const vps = mapas.map(m => {
        const r = m.retangulo, x1 = r.x * PT_MM, x2 = (r.x + r.w) * PT_MM, y1 = h - (r.y + r.h) * PT_MM, y2 = h - r.y * PT_MM;
        const { x0, x1: e1, y0, y1: n1 } = m.quadro, ll = (e, n) => fromUtm(e, n, plano.zona, plano.sul);
        const cantos = [ll(x0, y0), ll(x0, n1), ll(e1, n1), ll(e1, y0)];   // inferior esquerdo, superior esquerdo, superior direito, inferior direito
        return ctx.obj({
            Type: 'Viewport', Name: PDFString.of('Mapa ' + m.numero), BBox: [num(x1), num(y1), num(x2), num(y2)],
            Measure: ctx.obj({
                Type: 'Measure', Subtype: 'GEO',
                GPTS: cantos.flatMap(c => [num(c.lat), num(c.lon)]),
                LPTS: [0, 0, 0, 1, 1, 1, 1, 0],
                GCS: ctx.obj(gcs)
            })
        });
    });
    pagina.node.set(PDFName.of('VP'), ctx.obj(vps));
}

/**
 * Lê o plano das marcas do PDF impresso, confere a impressão e grava a georreferência.
 * @param {object} PDFLib biblioteca pdf-lib (carregada por catalogos/pdf-lib.js)
 * @param {Uint8Array} pdfBytes PDF impresso
 * @returns {Promise<{ok:true, bytes:Uint8Array, mapas:number}|{ok:false, mensagens:string[]}>}
 */
export async function georreferenciarPdf(PDFLib, pdfBytes) {
    let pdf;
    try { pdf = await PDFLib.PDFDocument.load(pdfBytes, { updateMetadata: false }); }
    catch { return { ok: false, mensagens: ['O arquivo não é um PDF válido.'] }; }

    const lido = lerPlanoDoPdf(PDFLib, pdf);
    if (lido.problemas.length) return { ok: false, mensagens: lido.problemas };
    const plano = lido.plano;
    if (!plano.mapas.length) return { ok: false, mensagens: ['Nenhum bloco Mapa do modelo está com "Georreferenciar no GeoPDF" ligado.'] };

    plano.mapas.forEach((m, i) => { m.numero = i + 1; });
    pdf.getPages().forEach((p, i) => { const ms = plano.mapas.filter(m => m.pagina === i); if (ms.length) gravarRegioes(PDFLib, pdf, p, ms, plano); });
    return { ok: true, bytes: await pdf.save({ useObjectStreams: false }), mapas: plano.mapas.length };
}

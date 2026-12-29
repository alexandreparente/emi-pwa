/* GeoPDF com um arquivo só: o plano gravado nas marcas de dados volta igual na leitura, e o PDF impresso basta para
 * georreferenciar. Roda sem navegador: os PDFs "impressos" são montados com a pdf-lib, com as marcas nas posições que a
 * impressão usaria (geopdf-marcas.js), e passam pelo mesmo georreferenciarPdf do diálogo. */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const modulo = (rel) => import(pathToFileURL(path.join(RAIZ, rel)).href);
/** pdf-lib do vendor (UMD): executada como script, como no navegador, deixa PDFLib no objeto global */
const PDFLib = (() => {
    const alvo = {};
    new Function('self', fs.readFileSync(path.join(RAIZ, 'base/nucleo/vendor/pdf-lib/pdf-lib.min.js'), 'utf8')).call(alvo, alvo);
    return alvo.PDFLib;
})();
/** proj4 no objeto global, como no navegador: as coordenadas UTM (nucleo/geo/utm.js) são dele */
require('vm').runInThisContext(fs.readFileSync(path.join(RAIZ, 'base/nucleo/vendor/proj4/proj4.js'), 'utf8'));
const PT = 72 / 25.4;

/** Plano de exemplo: A3 paisagem, zona 23 Sul, mapa principal na página 1 e um segundo mapa na página 2 */
const PLANO = {
    dims: { w: 420, h: 297 }, total: 2, zona: 23, sul: true,
    mapas: [
        { pagina: 0, retangulo: { x: 12.5, y: 20.25, w: 250, h: 180.75 }, quadro: { x0: 180000.12, x1: 205000.5, y0: 8240000, y1: 8258075.33 } },
        { pagina: 1, retangulo: { x: 300, y: 30, w: 100, h: 80 }, quadro: { x0: -1234.5, x1: 1000000, y0: 9999999.99, y1: 10000000 } }
    ]
};

/** PDF como a impressão do Chrome sairia: cada marca é um retângulo `re` preenchido sob um ExtGState com a transparência
 *  (`ca`) do seu conjunto, com marcas de registro e de dados (bits) em cada página; `escala` simula impressão fora de 100% */
async function pdfImpresso({ registro }, plano, paginas, { escala = 1 } = {}) {
    const pdf = await PDFLib.PDFDocument.create();
    const { pushGraphicsState, popGraphicsState, setGraphicsState, setFillingRgbColor, rectangle, fill } = PDFLib;
    for (const bits of paginas) {
        const { w, h } = plano.dims, pg = pdf.addPage([w * PT, h * PT]);
        const estados = registro.ALFA_MARCA.map(ca => pg.node.newExtGState('GS', pdf.context.obj({ Type: 'ExtGState', ca })));
        const desenha = (p, k) => pg.pushOperators(
            pushGraphicsState(), setGraphicsState(estados[k]), setFillingRgbColor(0, 0, 0),
            rectangle((p.x * escala - registro.MARCA_MM / 2) * PT, (h - p.y * escala - registro.MARCA_MM / 2) * PT, registro.MARCA_MM * PT, registro.MARCA_MM * PT),
            fill(), popGraphicsState());
        registro.marcasEsperadas(w, h).forEach((conj, k) => conj.forEach(p => desenha(p, k)));
        (bits || []).forEach((b, i) => desenha(registro.posicaoDado(i), b));
        pg.drawText('Conteúdo da página', { x: 100, y: 300, size: 12 });
    }
    return pdf.save();
}

module.exports = {
    nome: 'GeoPDF: plano gravado nas marcas de dados e georreferenciamento só com o PDF',
    async run() {
        const dados = await modulo('js/nucleo/geopdf/geopdf-dados.js');
        const registro = await modulo('js/nucleo/geopdf/geopdf-marcas.js');
        const { georreferenciarPdf } = await modulo('js/nucleo/geopdf/georref.js');
        const { fromUtm } = await modulo('base/nucleo/geo/utm.js');
        const mods = { dados, registro };

        // 1) codificação: ida e volta sem perda (retângulo em 0,01 mm, quadro em cm)
        const bits = dados.codificarPlano(PLANO);
        afirmar.ok(bits && bits.every(b => b === 0 || b === 1), 'bits do plano');
        const volta = dados.decodificarPlano(i => bits[i]);
        afirmar.ok(volta.plano, 'plano decodificado: ' + volta.erro);
        afirmar.igual(volta.plano, PLANO, 'plano lido igual ao gravado');
        afirmar.igual(volta.bits.length, bits.length, 'leitura para no fim do plano');

        // 2) qualquer bit trocado é detectado pelo CRC; marca ausente não vira dado
        for (const i of [0, 5, 40, 200, bits.length - 1]) {
            const r = dados.decodificarPlano(j => (j === i ? 1 - bits[j] : bits[j]));
            afirmar.ok(r.erro, `bit ${i} trocado passou sem erro`);
        }
        afirmar.igual(dados.decodificarPlano(() => -1).erro, 'sem-dados', 'PDF sem marcas de dados');
        afirmar.igual(dados.decodificarPlano(j => (j === 100 ? -1 : bits[j])).erro, 'ilegivel', 'marca de dados faltando');

        // 3) limites do formato: mais de 15 mapas ou valor fora do intervalo não grava nada
        afirmar.igual(dados.codificarPlano({ ...PLANO, mapas: Array(16).fill(PLANO.mapas[0]) }), null, 'mais de 15 mapas');
        afirmar.igual(dados.codificarPlano({ ...PLANO, total: 300 }), null, 'total de páginas fora do intervalo');
        afirmar.igual(dados.codificarPlano(null), null, 'sem plano (nenhuma camada)');

        // 4) a grade de dados cabe no papel e não encosta nas marcas de registro (A5 retrato, o menor papel)
        const ultima = registro.posicaoDado(bits.length - 1), reg = registro.marcasEsperadas(148, 210).flat();
        afirmar.ok(registro.posicaoDado(registro.DADOS_COLUNAS - 1).x < 148 - 8, 'grade mais larga que o A5');
        afirmar.ok(ultima.y < 60, 'grade alta demais: ' + ultima.y);
        for (let i = 0; i < bits.length; i++) {
            const p = registro.posicaoDado(i);
            afirmar.ok(reg.every(r => Math.hypot(r.x - p.x, r.y - p.y) >= 1.4), `marca de dados ${i} encosta numa de registro`);
        }

        // 5) PDF impresso com as marcas: o georreferenciamento lê o plano e grava uma região /VP por mapa, na página certa
        const ok = await georreferenciarPdf(PDFLib, await pdfImpresso(mods, PLANO, [bits, bits]));
        afirmar.ok(ok.ok, 'GeoPDF recusado: ' + (ok.mensagens || []).join(' | '));
        afirmar.igual(ok.mapas, 2, 'mapas georreferenciados');
        const geo = await PDFLib.PDFDocument.load(ok.bytes);
        const vp = (n) => geo.context.lookup(geo.getPage(n).node.get(PDFLib.PDFName.of('VP')));
        const n0 = (arr) => arr.asArray().map(x => x.asNumber());
        const v1 = geo.context.lookup(vp(0).get(0));
        afirmar.igual(vp(0).size(), 1, 'regiões na página 1');
        afirmar.igual(vp(1).size(), 1, 'regiões na página 2');
        afirmar.igual(v1.get(PDFLib.PDFName.of('Name')).decodeText(), 'Mapa 1', 'nome da região');
        const bbox = n0(v1.get(PDFLib.PDFName.of('BBox'))), r = PLANO.mapas[0].retangulo, H = 297 * PT;
        [r.x * PT, H - (r.y + r.h) * PT, (r.x + r.w) * PT, H - r.y * PT].forEach((v, i) => afirmar.perto(bbox[i], v, 1e-3, 'BBox ' + i));
        const gpts = n0(geo.context.lookup(v1.get(PDFLib.PDFName.of('Measure'))).get(PDFLib.PDFName.of('GPTS')));
        const q = PLANO.mapas[0].quadro, c0 = fromUtm(q.x0, q.y0, 23, true), c2 = fromUtm(q.x1, q.y1, 23, true);
        afirmar.perto(gpts[0], c0.lat, 1e-6, 'latitude do canto inferior esquerdo');
        afirmar.perto(gpts[1], c0.lon, 1e-6, 'longitude do canto inferior esquerdo');
        afirmar.perto(gpts[4], c2.lat, 1e-6, 'latitude do canto superior direito');
        afirmar.perto(gpts[5], c2.lon, 1e-6, 'longitude do canto superior direito');

        // 6) recusas, com a mensagem que orienta o usuário
        const recusa = async (bytes, re, msg) => {
            const r = await georreferenciarPdf(PDFLib, bytes);
            afirmar.ok(!r.ok && r.mensagens.some(m => re.test(m)), msg + ': ' + JSON.stringify(r.mensagens || r.ok));
        };
        await recusa(await pdfImpresso(mods, PLANO, [null, null]), /não traz os dados do layout/, 'PDF sem marcas de dados');
        await recusa(await pdfImpresso(mods, PLANO, [bits, bits], { escala: 0.97 }), /não está a 100%/, 'impressão a 97%');
        await recusa(await pdfImpresso(mods, PLANO, [bits]), /tem 1 página\(s\), mas o layout tem 2/, 'página faltando');
        const outro = dados.codificarPlano({ ...PLANO, mapas: [{ ...PLANO.mapas[0], pagina: 1 }, PLANO.mapas[1]] });
        await recusa(await pdfImpresso(mods, PLANO, [bits, outro]), /outra impressão do layout/, 'páginas de impressões diferentes');
        await recusa(new Uint8Array([1, 2, 3]), /não é um PDF válido/, 'arquivo que não é PDF');
    }
};

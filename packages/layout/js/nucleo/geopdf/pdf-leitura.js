import { ALFA_MARCA, marcasEsperadas, posicaoDado } from './registro.js';
import { decodificarPlano } from './dados.js';

/**
 * Leitura do PDF impresso pelo Chrome: acha as marcas de cada página no conteúdo (retângulos preenchidos com a
 * transparência das marcas, já com as transformações `cm` aplicadas). As de registro dão a medida da impressão (escala e
 * deslocamento, que precisam ser 100% e zero); com ela, as de dados devolvem o plano de georreferenciamento (dados.js).
 *
 *   lerPlanoDoPdf(PDFLib, pdf) → { plano, problemas }   problemas: mensagens para o usuário (vazio = impressão correta)
 */
const PT_MM = 25.4 / 72;
const mult = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
const aplicar = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** Texto do conteúdo (descomprimido) da página */
function conteudoDaPagina(PDFLib, page) {
    const { PDFArray, PDFRawStream, decodePDFRawStream } = PDFLib;
    const ctx = page.doc.context, c = page.node.Contents();
    const fluxos = !c ? [] : c instanceof PDFArray ? c.asArray().map(r => ctx.lookup(r)) : [c];
    const partes = fluxos.map(f => (f instanceof PDFRawStream ? decodePDFRawStream(f).decode() : f.getContents()));
    return partes.map(p => new TextDecoder('latin1').decode(p)).join('\n');
}

/** Transparência (`ca`) de cada ExtGState da página, por nome: { G4: 0.0118, ... } */
function alfasDaPagina(PDFLib, page) {
    const { PDFName, PDFDict, PDFNumber } = PDFLib, ctx = page.doc.context, out = {};
    const res = page.node.Resources(), gs = res && ctx.lookup(res.get(PDFName.of('ExtGState')));
    if (gs instanceof PDFDict) gs.entries().forEach(([nome, ref]) => {
        const d = ctx.lookup(ref), ca = d instanceof PDFDict && ctx.lookup(d.get(PDFName.of('ca')));
        if (ca instanceof PDFNumber) out[nome.asString().replace(/^\//, '')] = ca.asNumber();
    });
    return out;
}

/** Centros (pt, origem no canto inferior esquerdo) dos retângulos desenhados com a transparência `alfa` (marcas de registro) */
export function marcasNoConteudo(texto, alfa, alfas) {
    const limpo = texto.replace(/\((?:\\.|[^\\)])*\)/g, ' ').replace(/<[0-9a-fA-F\s]*>/g, ' ');
    const tok = limpo.split(/[\s\[\]]+/).filter(Boolean);
    let ctm = [1, 0, 0, 1, 0, 0], pilha = [], ca = 1, args = [], nome = '';
    const tol = 0.0015, achadas = [];
    for (const t of tok) {
        if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) { args.push(parseFloat(t)); continue; }
        if (t[0] === '/') { nome = t.slice(1); continue; }
        if (t === 'q') pilha.push([ctm, ca]);
        else if (t === 'Q') [ctm, ca] = pilha.pop() || [ctm, ca];
        else if (t === 'cm' && args.length >= 6) ctm = mult(args.slice(-6), ctm);
        else if (t === 'gs' && alfas[nome] !== undefined) ca = alfas[nome];
        else if (t === 're' && args.length >= 4 && Math.abs(ca - alfa) <= tol) {
            const [x, y, w, h] = args.slice(-4);
            achadas.push(aplicar(ctm, x + w / 2, y + h / 2));
        }
        args = [];
    }
    return achadas;
}

/** Medida da impressão de uma página, pelas marcas de registro esperadas num papel de w × h mm: { medida, marcas } ou { problema } */
function medirPagina(PDFLib, page, w, h, ondeEsta) {
    const height = page.getMediaBox().height;
    const texto = conteudoDaPagina(PDFLib, page), alfas = alfasDaPagina(PDFLib, page), esp = marcasEsperadas(w, h);
    // cada conjunto de marcas dá a sua medida (escala e deslocamento); os dois precisam existir e concordar
    const medidas = [], marcas = [];
    for (let k = 0; k < 2; k++) {
        const achadas = marcasNoConteudo(texto, ALFA_MARCA[k], alfas).map(([x, y]) => ({ x: x * PT_MM, y: (height - y) * PT_MM }));
        const par = esp[k].map(e => achadas.reduce((m, a) => (Math.hypot(a.x - e.x, a.y - e.y) < Math.hypot(m.x - e.x, m.y - e.y) ? a : m), { x: 1e9, y: 1e9 }));
        if (achadas.length < 4 || new Set(par.map(p => p.x + ',' + p.y)).size < 4 || par.some((p, i) => Math.hypot(p.x - esp[k][i].x, p.y - esp[k][i].y) > 60))
            return { problema: `${ondeEsta}as marcas de registro não foram encontradas. O PDF precisa ser impresso por este aplicativo, com o papel do layout, Margens: Nenhuma e Escala: 100%; margens grandes podem cortar os cantos.` };
        marcas.push(achadas);
        medidas.push({ ...reta(esp[k].map(e => e.x), par.map(p => p.x)), ...reta(esp[k].map(e => e.y), par.map(p => p.y), 'y') });
    }
    const [A, B] = medidas;
    if (Math.abs(A.sx - B.sx) > 0.003 || Math.abs(A.sy - B.sy) > 0.003 || Math.abs(A.tx - B.tx) > 0.8 || Math.abs(A.ty - B.ty) > 0.8)
        return { problema: `${ondeEsta}as marcas de registro não concordam entre si (algum elemento da página pode estar confundindo a leitura). Imprima de novo, pelo botão "Imprimir / PDF" deste aplicativo.` };
    const medida = { sx: (A.sx + B.sx) / 2, sy: (A.sy + B.sy) / 2, dx: (A.tx + B.tx) / 2, dy: (A.ty + B.ty) / 2 };
    if (Math.abs(medida.sx - 1) > 0.004 || Math.abs(medida.sy - 1) > 0.004)
        return { problema: `${ondeEsta}a impressão não está a 100%: escala medida de ${(((medida.sx + medida.sy) / 2) * 100).toFixed(1).replace('.', ',')}%. Na janela de impressão, em Mais definições, deixe Escala em Padrão (100%) e desmarque "Ajustar à página".` };
    if (Math.abs(medida.dx) > 1.2 || Math.abs(medida.dy) > 1.2)
        return { problema: `${ondeEsta}a impressão está deslocada ${Math.abs(medida.dx).toFixed(1).replace('.', ',')} mm na horizontal e ${Math.abs(medida.dy).toFixed(1).replace('.', ',')} mm na vertical. Na janela de impressão, em Mais definições, escolha Margens: Nenhuma.` };
    return { medida, marcas };
}

/** Bit gravado na posição i da grade de dados (já corrigida pela medida): 0, 1 ou -1 (sem marca, ou com as duas) */
function leitorDeBits({ medida: { sx, sy, dx, dy }, marcas }) {
    return (i) => {
        const p = posicaoDado(i), q = { x: sx * p.x + dx, y: sy * p.y + dy };
        const perto = k => marcas[k].some(a => Math.hypot(a.x - q.x, a.y - q.y) < 0.6);
        const a = perto(0), b = perto(1);
        return a === b ? -1 : (b ? 1 : 0);
    };
}

const SEM_DADOS = {
    'sem-dados': 'o PDF não traz os dados do layout. Imprima de novo pelo botão "Imprimir / PDF" deste aplicativo, com destino "Salvar como PDF".',
    versao: 'os dados do layout gravados no PDF são de outra versão do aplicativo. Imprima de novo pelo botão "Imprimir / PDF".',
    ilegivel: 'parte dos dados do layout gravados no PDF não pôde ser lida. Imprima de novo pelo botão "Imprimir / PDF", com Margens: Nenhuma e Escala: 100%.',
    corrompido: 'os dados do layout gravados no PDF estão corrompidos. Imprima de novo pelo botão "Imprimir / PDF".'
};

/** Plano de georreferenciamento gravado no PDF, com a impressão de todas as páginas conferida */
export function lerPlanoDoPdf(PDFLib, pdf) {
    const paginas = pdf.getPages(), mm = (v) => Math.round(v * PT_MM * 10) / 10;
    const lerPagina = (page, n) => {
        const { width, height } = page.getMediaBox(), ondeEsta = `Página ${n}: `;
        const med = medirPagina(PDFLib, page, mm(width), mm(height), ondeEsta);
        if (med.problema) return { problema: med.problema };
        const r = decodificarPlano(leitorDeBits(med));
        return r.erro ? { problema: ondeEsta + SEM_DADOS[r.erro] } : r;
    };
    const primeira = lerPagina(paginas[0], 1);
    if (primeira.problema) return { problemas: [primeira.problema] };
    const plano = primeira.plano, chave = primeira.bits.join('');
    if (paginas.length !== plano.total)
        return { problemas: [`O PDF tem ${paginas.length} página(s), mas o layout tem ${plano.total}. Imprima todas as páginas, sem escolher intervalo.`] };
    const problemas = [];
    paginas.forEach((page, i) => {
        const { width, height } = page.getMediaBox(), w = width * PT_MM, h = height * PT_MM, ondeEsta = `Página ${i + 1}: `;
        if (Math.abs(w - plano.dims.w) > 1.5 || Math.abs(h - plano.dims.h) > 1.5) {
            problemas.push(`${ondeEsta}o papel do PDF mede ${Math.round(w)} × ${Math.round(h)} mm, mas o layout é de ${plano.dims.w} × ${plano.dims.h} mm. Na janela de impressão, escolha o tamanho de papel e a orientação do layout.`);
            return;
        }
        if (i === 0) return;
        const r = lerPagina(page, i + 1);
        if (r.problema) problemas.push(r.problema);
        else if (r.bits.join('') !== chave) problemas.push(`${ondeEsta}a página é de outra impressão do layout. Imprima o layout de uma vez, sem juntar páginas de PDFs diferentes.`);
    });
    return { plano, problemas };
}

/** Reta medido = escala × esperado + deslocamento (mínimos quadrados); devolve { sx, tx } (ou { sy, ty } com eixo 'y') */
function reta(esperado, medido, eixo = 'x') {
    const n = esperado.length, me = esperado.reduce((s, v) => s + v, 0) / n, mm = medido.reduce((s, v) => s + v, 0) / n;
    const cov = esperado.reduce((s, v, i) => s + (v - me) * (medido[i] - mm), 0), vr = esperado.reduce((s, v) => s + (v - me) ** 2, 0);
    const esc = vr ? cov / vr : 1;
    return eixo === 'x' ? { sx: esc, tx: mm - esc * me } : { sy: esc, ty: mm - esc * me };
}

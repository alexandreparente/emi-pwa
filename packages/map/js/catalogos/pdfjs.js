/**
 * Biblioteca PDF.js (vendor/pdfjs, módulo ES, que vem com o app): carregada na primeira vez que for preciso, com o worker
 * servido pelo próprio site (a CSP só aceita scripts dele) e sem `eval` (isEvalSupported: false nas aberturas).
 *   carregarPdfJs()            → promessa com o módulo `pdfjsLib`
 *   abrirPdf(pdfjsLib, bytes)  → promessa com o documento (PDFDocumentProxy)
 */
const VENDOR = new URL('../../vendor/pdfjs/', import.meta.url).href;
let promessa = null;

export function carregarPdfJs() {
    promessa = promessa || import(VENDOR + 'pdf.min.mjs').then(lib => {
        lib.GlobalWorkerOptions.workerSrc = VENDOR + 'pdf.worker.min.mjs';
        return lib;
    }).catch(e => { promessa = null; throw new Error('não foi possível carregar a biblioteca de PDF (' + e.message + ')'); });
    return promessa;
}

export const abrirPdf = (lib, bytes) => lib.getDocument({ data: bytes, isEvalSupported: false, wasmUrl: VENDOR + 'wasm/', useSystemFonts: true }).promise;

/**
 * Biblioteca pdf-lib (vendor/pdf-lib), que vem com o app: carregada na primeira vez que for preciso.
 * Devolve uma promessa com o objeto `PDFLib`.
 */
let promessaLib = null;

export function carregarPdfLib() {
    if (globalThis.PDFLib) return Promise.resolve(globalThis.PDFLib);
    promessaLib = promessaLib || new Promise((ok, erro) => {
        const s = document.createElement('script');
        s.src = new URL('../../nucleo/vendor/pdf-lib/pdf-lib.min.js', import.meta.url).href;
        s.onload = () => ok(globalThis.PDFLib);
        s.onerror = () => { promessaLib = null; erro(new Error('não foi possível carregar a biblioteca de PDF')); };
        document.head.appendChild(s);
    });
    return promessaLib;
}

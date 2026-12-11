import { TIPOS } from './tipos.js';
/**
 * Desenho dos blocos. Cada tipo registra uma função (bloco, ctx) → HTML do conteúdo,
 * `null` (sem dados ainda: o bloco aparece como quadro cinza) ou `{ ph: 'mensagem' }` (quadro cinza com um aviso).
 * ctx: { modelo, doc, st, pagina:{w,h}, n, total, esc }
 */
const RENDER = {};
export function registrarRender(tipo, fn) { RENDER[tipo] = fn; }
export function renderBloco(b, ctx) {
    const fn = RENDER[b.tipo];
    return fn ? fn(b, ctx) : { ph: 'tipo de bloco sem desenho: ' + b.tipo };
}
export { TIPOS };

/** Utilitários de texto e formatação (funções puras). */

/** Escapa texto para HTML/SVG */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Número com até 3 casas, sem zeros sobrando (para atributos SVG) */
export const n3 = (v) => String(Math.round(v * 1000) / 1000);

/** Texto para comparação: sem acentos, minúsculo, espaços colapsados e aparados */
export const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

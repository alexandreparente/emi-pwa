/** Utilitários numéricos puros (sem DOM; usáveis em Worker). */

/** Limita `v` ao intervalo [min, max]. */
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/** Número com até 3 casas, sem zeros sobrando (para atributos SVG) */
export const n3 = (v) => String(Math.round(v * 1000) / 1000);

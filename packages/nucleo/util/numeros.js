/** Utilitários numéricos puros (sem DOM; usáveis em Worker). */

/** Limita `v` ao intervalo [min, max]. */
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

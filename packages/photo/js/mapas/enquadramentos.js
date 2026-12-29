import { enquadrar } from './mapa-ol.js';

/**
 * Centro e zoom de cada mapa do relatório: automáticos (todas as fotos com margem) ou os escolhidos na barra de ajuste (ajuste.js).
 * Valem enquanto o relatório está aberto. A chave é o nome da seção, ou CHAVE_GERAL.
 */
export const CHAVE_GERAL = '\u0000geral';

/** chave → { vista: { lat, lon, z }, pontos: Set } (pontos: os lugares que o mapa tinha ao ser ajustado) */
const ajustes = new Map();
const lugar = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);

export function guardarAjuste(chave, pontos, vista) { ajustes.set(chave, { vista, pontos: new Set(pontos.map(lugar)) }); }
export function apagarAjuste(chave) { ajustes.delete(chave); }

/**
 * Vista de um mapa. O ajuste resiste à retirada de fotos; com uma foto em lugar novo, que poderia ficar fora do mapa, volta o automático.
 * @param {[number, number][]} pontos  Lugares que decidem se o ajuste ainda vale
 * @param {[number, number][]} [area]  O que o enquadramento automático mostra (padrão: os pontos)
 */
export function vistaDoMapa(chave, pontos, W, H, area = pontos) {
    const a = ajustes.get(chave);
    if (a && pontos.every(p => a.pontos.has(lugar(p)))) return a.vista;
    ajustes.delete(chave);
    return enquadrar(area, W, H);
}

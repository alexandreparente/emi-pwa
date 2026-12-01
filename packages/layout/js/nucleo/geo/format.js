/** Formatação de coordenadas e números no padrão brasileiro. Funções puras. */

/**
 * Graus decimais → graus, minutos e segundos.
 * @param {number} v valor em graus
 * @param {'lat'|'lon'} eixo define o hemisfério (N/S ou E/W)
 * @param {{dec?:number, sep?:string, min?:string, seg?:string}} [o] casas dos segundos,
 *   separador decimal e símbolos de minuto e segundo
 */
export function formatDms(v, eixo, o = {}) {
    const { dec = 2, sep = ',', min = "'", seg = '"' } = o;
    const hemi = eixo === 'lat' ? (v < 0 ? 'S' : 'N') : (v < 0 ? 'W' : 'E');
    const a = Math.abs(v);
    const f = Math.pow(10, dec);
    let total = Math.round(a * 3600 * f);           // arredonda em centésimos de segundo
    const sFull = total / f;
    let g = Math.floor(sFull / 3600);
    let m = Math.floor((sFull - g * 3600) / 60);
    let s = sFull - g * 3600 - m * 60;
    s = Math.round(s * f) / f;
    const st = s.toFixed(dec).replace('.', sep);
    const pad = s < 10 ? '0' + st : st;
    return g + '°' + String(m).padStart(2, '0') + min + pad + seg + hemi;
}

/** Número com separador de milhar (ponto) e decimal (vírgula): 9182387 → "9.182.387" */
export function formatNumberPt(v, dec = 0) {
    return v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** ISO (aaaa-mm-dd…) → "02 de outubro de 2022", sem depender do fuso */
/** "01/07/2024" de uma data ISO (só o dia, sem fuso), ou '' */
export function formatDataNumerica(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

export function formatDataExtenso(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return '';
    return `${m[3]} de ${MESES[Number(m[2]) - 1]} de ${m[1]}`;
}

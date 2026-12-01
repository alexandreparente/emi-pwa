const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dois = (v) => String(v).padStart(2, '0');

/** Lê dd/mm/aaaa; devolve { y, m, d } ou null se o texto não for uma data existente */
export function parseDate(text) {
    const t = String(text == null ? '' : text).trim();
    const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return null;
    const [y, mo, d] = [+m[3], +m[2], +m[1]];
    const date = new Date(y, mo - 1, d);
    return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? { y, m: mo, d } : null;
}

/** Texto dd/mm/aaaa de uma data ({ y, m, d } ou Date) */
export function formatDate(date) {
    const d = date instanceof Date ? { y: date.getFullYear(), m: date.getMonth() + 1, d: date.getDate() } : date;
    return dois(d.d) + '/' + dois(d.m) + '/' + d.y;
}
/** Data (`{ d, m, y }`) no formato: 'extenso' (24 de novembro de 2026), 'data' (24/11/2026) ou 'iso' (2026-11-24) */
export function formatarData(p, formato) {
    if (!p) return '';
    if (formato === 'data') return dois(p.d) + '/' + dois(p.m) + '/' + p.y;
    if (formato === 'iso') return p.y + '-' + dois(p.m) + '-' + dois(p.d);
    return dois(p.d) + ' de ' + MESES[p.m - 1] + ' de ' + p.y;
}
/** Data e hora de um Date: 'data-hora-seg' (24/11/2026 16:04:38), 'data-hora', 'data', 'extenso', 'extenso-hora' (24 de novembro de 2026, 16:04) ou 'iso' (2026-11-24 16:04) */
export function formatarDataHora(dt, formato) {
    const p = { d: dt.getDate(), m: dt.getMonth() + 1, y: dt.getFullYear() }, hm = dois(dt.getHours()) + ':' + dois(dt.getMinutes());
    switch (formato) {
        case 'data-hora': return formatarData(p, 'data') + ' ' + hm;
        case 'data': return formatarData(p, 'data');
        case 'extenso': return formatarData(p, 'extenso');
        case 'extenso-hora': return formatarData(p, 'extenso') + ', ' + hm;
        case 'iso': return formatarData(p, 'iso') + ' ' + hm;
        default: return formatarData(p, 'data') + ' ' + hm + ':' + dois(dt.getSeconds());
    }
}

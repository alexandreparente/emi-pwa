
/**
 * Converte uma cor em formato Hexadecimal (#RRGGBB ou #RGB) para a sintaxe rgba(r,g,b,a)
 * utilizada diretamente pela API de Canvas 2D.
 *
 * @param {string} hex Código hexadecimal de cor (ex: '#15306e')
 * @param {number} alpha Opacidade normalizada entre 0.0 e 1.0
 * @returns {string} Declaração CSS rgba(r,g,b,a)
 */
export function hexToRGBA(hex, alpha) {
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const num = parseInt(c, 16);
    // Extrai os 8 bits mais significativos para Red, os médios para Green e os inferiores para Blue
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
}

/**
 * Normaliza qualquer ângulo numérico para o intervalo circular padrão de bússola [0, 360 graus).
 * Suporta valores negativos (ex: -90° vira 270°) e voltas completas superiores a 360°.
 *
 * @param {number|null} v Ângulo em graus brutos
 * @returns {number|null} Ângulo estritamente entre 0 e 359.999°
 */
export function normAngle(v) {
    if (v === null || isNaN(v)) return null;
    return ((Number(v) % 360) + 360) % 360;
}

/**
 * Mapeia um azimute em graus decimais para a rosa dos ventos de 8 rumos em português.
 * Divide a circunferência de 360° em 8 setores de 45° cada:
 * Setor 0 (337.5° a 22.5°)   -> Norte
 * Setor 1 (22.5° a 67.5°)    -> Nordeste
 * Setor 2 (67.5° a 112.5°)   -> Leste
 * Setor 3 (112.5° a 157.5°)  -> Sudeste
 * Setor 4 (157.5° a 202.5°)  -> Sul
 * Setor 5 (202.5° a 247.5°)  -> Sudoeste
 * Setor 6 (247.5° a 292.5°)  -> Oeste
 * Setor 7 (292.5° a 337.5°)  -> Noroeste
 *
 * @param {number|null} v Azimute em graus
 * @returns {string} Nome textual do ponto cardeal ou colateral
 */
export function getCardinal(v) {
    if (v === null || isNaN(v)) return '';
    const directions = ['Norte', 'Nordeste', 'Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'];
    const idx = Math.round(normAngle(v) / 45) % 8;
    return directions[idx];
}

/**
 * Azimute no formato `mode` (o escolhido na tela chega de report/description.js).
 * @param {number|null} v Azimute em graus
 * @param {'deg'|'deg1'|'card'|'deg-card'} mode 123° | 123,4° | Noroeste | 123° (Noroeste)
 * @returns {string}
 */
export function formatHeading(v, mode = 'deg-card') {
    if (v === null || isNaN(v)) return '';
    const n = normAngle(v);
    const deg = String(Math.round(n) % 360) + '°';
    const deg1 = (Math.round(n * 10) / 10 % 360).toFixed(1).replace('.', ',') + '°';
    const card = getCardinal(n);
    if (mode === 'deg') return deg;
    if (mode === 'deg1') return deg1;
    if (mode === 'card') return card;
    return deg + ' (' + card + ')';
}

/**
 * Nome do arquivo no formato `mode` (o escolhido na tela chega de report/description.js).
 * @param {string} name Nome do arquivo (ex.: DSP123.JPG)
 * @param {'ext'|'name'} mode Com extensão ou só o nome
 * @returns {string}
 */
export function formatFileName(name, mode = 'ext') {
    const text = String(name || '');
    return mode === 'name' ? text.replace(/\.[^./\\]+$/, '') : text;
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/**
 * Converte a data/hora do EXIF ("AAAA:MM:DD HH:MM:SS", também aceita hífens e "T") para texto em português.
 * Formatos (exemplo para 7 de janeiro de 2026, 14:30:00):
 *   só data:        dmy 07/01/2026 | dmmmy 07/jan/2026 | dext 07 de janeiro de 2026
 *   data e hora:    dmy-hm 07/01/2026 14:30 | dmy-hms 07/01/2026 14:30:00 | dmy-h 07/01/2026 14h30 |
 *                   dmy-as 07/01/2026 às 14:30 | dext-as 07 de janeiro de 2026 às 14:30 | ymd-hms 2026-01-07 14:30:00
 * Se a origem não tiver hora, os formatos com hora mostram só a data. Texto fora do padrão volta sem alteração.
 *
 * @param {string} raw
 * @param {string} fmt Um dos formatos acima
 * @returns {string}
 */
export function formatDateTime(raw, fmt = 'dmy-hm') {
    const text = String(raw || '').trim();
    if (!text) return '';
    const m = text.match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (!m) return text;
    const [, y, mo, d, hh, mm] = m;
    const ss = m[6] || '00';
    const mi = Math.max(0, Math.min(11, parseInt(mo, 10) - 1));
    const dmy = d + '/' + mo + '/' + y;
    const dext = d + ' de ' + MESES[mi] + ' de ' + y;
    const hm = hh !== undefined ? hh + ':' + mm : '';
    switch (fmt) {
        case 'dmmmy': return d + '/' + MESES[mi].slice(0, 3) + '/' + y;
        case 'dext': return dext;
        case 'dmy-hms': return hm ? dmy + ' ' + hm + ':' + ss : dmy;
        case 'dmy-h': return hm ? dmy + ' ' + hh + 'h' + mm : dmy;
        case 'dmy-as': return hm ? dmy + ' às ' + hm : dmy;
        case 'dext-as': return hm ? dext + ' às ' + hm : dext;
        case 'ymd-hms': return y + '-' + mo + '-' + d + (hm ? ' ' + hm + ':' + ss : '');
        case 'dmy': return dmy;
        default: return hm ? dmy + ' ' + hm : dmy;   // dmy-hm
    }
}

/** Par de coordenadas no formato `mode` (o escolhido na tela chega de report/description.js) */
export function formatGpsPair(exif, mode = 'gms') {
    const one = (v, isLat) => {
        if (mode === 'gd') return v.toFixed(6) + '°';
        const hemi = isLat ? (v >= 0 ? 'N' : 'S') : (v >= 0 ? 'L' : 'O');
        const a = Math.abs(v);
        const tot = Math.round(a * 3600 * 100) / 100;
        const deg = Math.floor(tot / 3600);
        const rem = tot - deg * 3600;
        const min = Math.floor(rem / 60);
        return deg + '°' + String(min).padStart(2, '0') + "'" + (rem - min * 60).toFixed(2).padStart(5, '0') + '" ' + hemi;
    };
    return 'LAT: ' + one(exif.latitude, true) + '  LON: ' + one(exif.longitude, false);
}

/**
 * Converte uma cor computada pelo navegador ("rgb(r, g, b)" ou "rgba(r, g, b, a)") em #rrggbb.
 * @param {string} css
 * @returns {string|null} null quando não for uma cor reconhecida ou for totalmente transparente
 */
export function cssColorToHex(css) {
    const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\s*\)$/.exec(String(css).trim());
    if (!m || (m[4] !== undefined && parseFloat(m[4]) === 0)) return null;
    return '#' + [m[1], m[2], m[3]].map(v => Number(v).toString(16).padStart(2, '0')).join('');
}

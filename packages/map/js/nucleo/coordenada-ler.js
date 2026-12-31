/**
 * Coordenada geográfica digitada na barra de pesquisa (modo Lat, lon), nos formatos de Configurações > Unidades:
 *   graus decimais:                 "-7,123456°, -34,567890°", "-7.123456 -34.56789", "7,123456 S; 34,56789 W"
 *   graus, minutos e segundos:      "7°07'24,44"S, 34°34'04,40"W", "-7°07'24" -34°34'04"", "7 07 24,44 S 34 34 04,40 W"
 * Vírgula ou ponto decimal; hemisfério por letra (N, S, E ou L, W ou O) ou pelo sinal; entre as duas, vírgula, ponto e vírgula ou espaço.
 *   lerLatLon(texto) → { lat, lon, formato: 'decimal' | 'gms' }, ou null
 * Ordem: sempre latitude, longitude. A letra que diz o contrário ("34 W 7 S") e a latitude acima de 90° não são aceitas.
 * "-7,115" (uma vírgula só, sem espaço nem sinal depois) é um número decimal, não um par: devolve null.
 * Função pura.
 */
const LETRA = '\\s*([NSELWO])?', SEPARADOR = '(?:\\s*[;,]\\s*|\\s+)';
const DECIMAL = '([+-]?)(\\d{1,3}(?:[.,]\\d+)?)()()\\s*°?' + LETRA;
const SIMBOLOS = '([+-]?)(\\d{1,3})\\s*°\\s*(\\d{1,2})\\s*\'\\s*(?:(\\d{1,2}(?:[.,]\\d+)?)\\s*")?' + LETRA;
const ESPACOS = '([+-]?)(\\d{1,3})\\s+(\\d{1,2})\\s+(\\d{1,2}(?:[.,]\\d+)?)' + LETRA;
const par = (angulo) => new RegExp('^' + angulo + SEPARADOR + angulo + '$');
const FORMATOS = [['gms', par(SIMBOLOS)], ['gms', par(ESPACOS)], ['decimal', par(DECIMAL)]];

const limpar = (texto) => String(texto ?? '').toUpperCase().replace(/[−–]/g, '-').replace(/[º˚]/g, '°')
    .replace(/[′’‘´`]/g, "'").replace(/[″“”]|''/g, '"')
    .replace(/([NSELWO])(?=[\d+-])/g, '$1 ').trim();   // "7°07'24"S34°34'04"W": a letra separa as duas

/** Partes do ângulo → { valor, eixo: 'lat' | 'lon' | null }, ou null (minuto ou segundo de 60 para cima, sinal que contradiz a letra) */
function angulo([sinal, graus, minutos, segundos, letra]) {
    const n = (t) => Number((t || '0').replace(',', '.')), m = n(minutos), s = n(segundos);
    if (m >= 60 || s >= 60) return null;
    const negativa = !!letra && 'SWO'.includes(letra);
    if (letra && ((sinal === '-' && !negativa) || (sinal === '+' && negativa))) return null;
    const valor = n(graus) + m / 60 + s / 3600;
    return { valor: valor && (negativa || sinal === '-') ? -valor : valor, eixo: letra ? ('NS'.includes(letra) ? 'lat' : 'lon') : null };
}

export function lerLatLon(texto) {
    const t = limpar(texto);
    if (/^[+-]?\d+,\d+$/.test(t)) return null;
    for (const [formato, regra] of FORMATOS) {
        const p = regra.exec(t);
        if (!p) continue;
        const a = angulo(p.slice(1, 6)), b = angulo(p.slice(6, 11));
        if (!a || !b || a.eixo === 'lon' || b.eixo === 'lat' || Math.abs(a.valor) > 90 || Math.abs(b.valor) > 180) return null;
        return { lat: a.valor, lon: b.valor, formato };
    }
    return null;
}

/**
 * Coordenada geográfica digitada na barra de pesquisa (modo Lat, lon), nos formatos de Configurações > Unidades:
 *   graus decimais:                 "-7,123456°, -34,567890°", "-7.123456 -34.56789", "7,123456 S; 34,56789 W"
 *   graus, minutos e segundos:      "7°07'24,44"S, 34°34'04,40"W", "-7°07'24" -34°34'04"", "7 07 24,44 S 34 34 04,40 W"
 * Vírgula ou ponto decimal; hemisfério por letra (N, S, E ou L, W ou O) ou pelo sinal; entre as duas, vírgula, ponto e vírgula ou espaço.
 *   lerCoordenadas(texto) → [{ lat, lon, formato: 'decimal' | 'gms', ordem: 'latlon' | 'lonlat' }], a mais provável primeiro
 * Ordem: a letra decide. Sem letra, valem as leituras possíveis (latitude até 90°); se só uma delas cai no Brasil, fica só ela;
 * senão, ficam as duas, com a latitude primeiro, como o aplicativo escreve.
 * "-7,115" (uma vírgula só, sem espaço nem sinal depois) é um número decimal, não um par: devolve [].
 * Função pura.
 */
const BRASIL = { sul: -34, norte: 5.5, oeste: -74, leste: -28 };
const noBrasil = (c) => c.lat >= BRASIL.sul && c.lat <= BRASIL.norte && c.lon >= BRASIL.oeste && c.lon <= BRASIL.leste;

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

export function lerCoordenadas(texto) {
    const t = limpar(texto);
    if (/^[+-]?\d+,\d+$/.test(t)) return [];
    for (const [formato, regra] of FORMATOS) {
        const p = regra.exec(t);
        if (!p) continue;
        const a = angulo(p.slice(1, 6)), b = angulo(p.slice(6, 11));
        if (!a || !b || (a.eixo && a.eixo === b.eixo)) return [];
        const leituras = [{ lat: a.valor, lon: b.valor, formato, ordem: 'latlon' }, { lat: b.valor, lon: a.valor, formato, ordem: 'lonlat' }]
            .filter(c => Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180);
        if (a.eixo || b.eixo) {
            const ordem = a.eixo === 'lat' || b.eixo === 'lon' ? 'latlon' : 'lonlat';
            return leituras.filter(c => c.ordem === ordem);
        }
        const aqui = leituras.filter(noBrasil);
        return aqui.length === 1 ? aqui : leituras;
    }
    return [];
}

/**
 * Casas decimais das coordenadas, áreas e comprimentos mostrados na tela (Configurações > Unidades, preferencias.casas),
 * com o padrão de cada uma. Usado pelo estado inicial, pelas preferências e pelos textos (nucleo/geo/textos.js).
 *   decimal:     coordenada em graus decimais; padrão, 6 (≈ 10 cm; com 2 seria ≈ 1 km)
 *   gms:         segundos da coordenada em graus, minutos e segundos; padrão, 2
 *   area:        área, em hectares ou em metros quadrados; padrão, 2
 *   comprimento: comprimento e perímetro, em metros ou em quilômetros; padrão, 2
 * As chaves das coordenadas são os valores de preferencias.coordenadas: cada formato guarda as suas casas.
 * Devolve: CASAS_MAX, CASAS_PADRAO, casasPadrao() (uma cópia nova), casasOk(n) e sanearCasas(raw).
 */
export const CASAS_MAX = 9;   // a precisão do desenho (nucleo/edicao/arredondar.js)
export const CASAS_PADRAO = { decimal: 6, gms: 2, area: 2, comprimento: 2 };

export const casasPadrao = () => ({ ...CASAS_PADRAO });

export const casasOk = (n) => Number.isInteger(n) && n >= 0 && n <= CASAS_MAX;

/** Só inteiros de 0 a CASAS_MAX; o resto volta ao padrão */
export function sanearCasas(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return Object.fromEntries(Object.entries(CASAS_PADRAO).map(([k, v]) => [k, casasOk(r[k]) ? r[k] : v]));
}

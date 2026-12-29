import { casasPadrao, sanearCasas } from './casas-decimais.js';

/**
 * Formato das coordenadas e unidades da área e do comprimento (Configurações > Unidades, no EMIMap e no EMILayout):
 *   { coordenadas: 'decimal' | 'gms', area: 'ha' | 'm2', comprimento: 'auto' | 'm' | 'km', casas }
 * Os textos saem de textos.js. O padrão é o mesmo nos dois aplicativos, menos o formato das coordenadas, que cada um diz qual
 * é (EMIMap: graus decimais; EMILayout: graus, minutos e segundos). Funções puras.
 *   UNIDADES (rótulo de cada opção)   unidadesPadrao(coordenadas)   sanearUnidades(raw, coordenadas)
 */
export const UNIDADES = {
    coordenadas: { decimal: 'Graus decimais (-7,123456°)', gms: 'Graus, minutos e segundos (7°07\'24,44"S)' },
    area: { ha: 'Hectares (ha)', m2: 'Metros quadrados (m²)' },
    comprimento: { auto: 'Automática (m; km a partir de 10 km)', m: 'Metros (m)', km: 'Quilômetros (km)' },
};

export const unidadesPadrao = (coordenadas = 'decimal') => ({ coordenadas, area: 'ha', comprimento: 'auto', casas: casasPadrao() });

/** Só valores conhecidos; o resto volta ao padrão */
export function sanearUnidades(raw, coordenadas = 'decimal') {
    const r = raw && typeof raw === 'object' ? raw : {}, padrao = unidadesPadrao(coordenadas);
    const u = Object.fromEntries(Object.entries(UNIDADES).map(([k, opcoes]) => [k, typeof r[k] === 'string' && Object.hasOwn(opcoes, r[k]) ? r[k] : padrao[k]]));
    return { ...u, casas: sanearCasas(r.casas) };
}

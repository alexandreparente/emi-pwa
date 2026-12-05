import { formatNumberPt } from './geo/format.js';

/**
 * Rotas sem internet (regras, sem tela): nomes dos perfis do motor (roadgraph-router), textos de distância e tempo,
 * mensagem de cada erro do motor, a cobertura de uma rede de ruas e a feição da rota para virar camada.
 *   PERFIS: id do motor → nome em português, na ordem da lista (a pé primeiro: o uso em campo)
 *   textoDistancia(m) → "850 m" ou "12,4 km";  textoDuracao(s) → "8 min" ou "1 h 05 min"
 *   mensagemErro(codigo, texto) → o aviso para o usuário
 *   coberturaDe(tiles) → { minLat, minLng, maxLat, maxLng } (os limites dos pedaços da rede) ou null
 *   dentro(cobertura, { lat, lng }) → o ponto está na área da rede?
 *   perfisDasRedes(redes) → [{ perfil, nome, rede }] (um por perfil; se duas redes têm o mesmo, vale a primeira)
 *   feicaoDaRota(rota, perfil) → Feature LineString com nome, observação, distância (m) e tempo (min) (colunas CAMPOS_ROTA)
 * Funções puras.
 */
export const PERFIS = {
    pedestrian: 'A pé',
    bicycle: 'Bicicleta',
    car: 'Carro',
    motorcycle: 'Moto',
    truck: 'Caminhão',
    train: 'Trem',
    metro: 'Metrô',
};

export const nomePerfil = (id) => PERFIS[id] || id;

export function textoDistancia(m) {
    if (!Number.isFinite(m)) return '';
    if (m < 1000) return `${formatNumberPt(Math.round(m))} m`;
    return `${formatNumberPt(m / 1000, m < 100000 ? 1 : 0)} km`;
}

export function textoDuracao(s) {
    if (!Number.isFinite(s)) return '';
    const min = Math.max(1, Math.round(s / 60));
    if (min < 60) return `${min} min`;
    return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}

const MENSAGENS = {
    ORIGIN_NOT_ON_GRAPH: 'A origem está longe de qualquer via da rede para este perfil.',
    DESTINATION_NOT_ON_GRAPH: 'O destino está longe de qualquer via da rede para este perfil.',
    NO_ROUTE: 'Não há caminho entre a origem e o destino nesta rede, para este perfil.',
    ROUTE_OUTSIDE_COVERAGE: 'A origem ou o destino estão fora da área da rede de ruas.',
    ROUTE_ACROSS_TILES: 'A rota passa por partes da rede que não se ligam.',
};

export function mensagemErro(codigo, texto) {
    return MENSAGENS[codigo] || ('Não foi possível calcular a rota' + (texto ? ` (${texto}).` : '.'));
}

export function coberturaDe(tiles) {
    const b = (tiles || []).map(t => t && t.bounds).filter(Boolean);
    if (!b.length) return null;
    return {
        minLat: Math.min(...b.map(x => x.minLat)), minLng: Math.min(...b.map(x => x.minLng)),
        maxLat: Math.max(...b.map(x => x.maxLat)), maxLng: Math.max(...b.map(x => x.maxLng)),
    };
}

export const dentro = (c, p) => !!c && !!p && p.lat >= c.minLat && p.lat <= c.maxLat && p.lng >= c.minLng && p.lng <= c.maxLng;

export function perfisDasRedes(redes) {
    const vistos = new Map();
    for (const r of redes || []) for (const perfil of r.perfis || []) if (!vistos.has(perfil)) vistos.set(perfil, r.id);
    const ordem = Object.keys(PERFIS);
    const pos = (p) => { const i = ordem.indexOf(p); return i < 0 ? ordem.length : i; };
    return [...vistos].sort((a, b) => pos(a[0]) - pos(b[0])).map(([perfil, rede]) => ({ perfil, nome: nomePerfil(perfil), rede }));
}

/** Colunas da camada criada com a rota (nucleo/camadas.js: campos) */
export const CAMPOS_ROTA = [{ nome: 'distancia_m', tipo: 'numero' }, { nome: 'tempo_min', tipo: 'numero' }];

export function feicaoDaRota(rota, perfil) {
    const dist = textoDistancia(rota.distanceMeters), tempo = textoDuracao(rota.durationSeconds);
    return {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: rota.geometry.coordinates.map(([x, y]) => [x, y]) },
        properties: {
            nome: `Rota (${nomePerfil(perfil).toLowerCase()})`,
            observacao: `${dist}, ${tempo}, calculada sem internet sobre a rede OpenStreetMap`,
            distancia_m: Math.round(rota.distanceMeters),
            tempo_min: Math.round(rota.durationSeconds / 60),
        },
    };
}

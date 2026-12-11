import { formatNumberPt } from '#nucleo/geo/coordenadas-formato.js';
import { normalizar } from './pesquisa-regras.js';

/**
 * Rotas sem internet (regras, sem tela): nomes dos perfis do motor (roadgraph-router), textos de distância e tempo,
 * mensagem de cada erro do motor, a cobertura de uma rede de ruas e a feição da rota para virar camada.
 *   PERFIS: id do motor → nome em português, na ordem da lista (a pé primeiro: o uso em campo)
 *   textoDistancia(m) → "850 m" ou "12,4 km";  textoDuracao(s) → "8 min" ou "1 h 05 min"
 *   mensagemErro(codigo, texto) → o aviso para o usuário
 *   coberturaDe(tiles) → { minLat, minLng, maxLat, maxLng } (os limites dos pedaços da rede) ou null
 *   dentro(cobertura, { lat, lng }) → o ponto está na área da rede?
 *   perfisDasRedes(redes) → [{ perfil, nome, rede }] (um por perfil, para os botões; rede = a primeira que tem o perfil)
 *   redesDaRota(redes, perfil, de, para) → as redes (sem erro) que têm o perfil e cobrem a origem e o destino, na ordem
 *     em que foram carregadas: a rota tenta uma por uma até dar certo
 *   mensagemSemRede(redes, perfil, de, para) → o aviso quando redesDaRota não acha nenhuma (perfil ausente, origem e
 *     destino em redes diferentes, ou um deles fora de todas)
 *   feicaoDaRota(rota, perfil) → Feature LineString com nome, observação, distância (m) e tempo (min) (colunas CAMPOS_ROTA)
 *   lerCoordenada(texto) → { lat, lng } de "-7.115, -34.861", "-7,115000, -34,861000" ou "-7,115; -34,861", ou null
 *   sanearLugar(valor) → { lat, lng } válido ou null
 *   sanearEnderecos(lista) → [{ id, nome, lat, lng }] (os endereços cadastrados em Configurações > Rotas, nas preferências;
 *     nome de 1 a 60 caracteres, sem repetir; até MAX_ENDERECOS)
 *   novoEndereco(nome, texto, lista) → o endereço novo, ou erro com o motivo (nome vazio ou repetido, coordenada inválida)
 *   sugestoesDeRota(qual, texto, enderecos) → [{ tipo, rotulo, detalhe, ponto? }] para a Origem ('origem') ou o Destino:
 *     na Origem, Meu local (o GPS); nos dois, os endereços cadastrados (filtrados pelo texto) e Marcar no mapa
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

const comPerfil = (redes, perfil) => (redes || []).filter(r => r && !r.erro && (r.perfis || []).includes(perfil));

export function redesDaRota(redes, perfil, de, para) {
    return comPerfil(redes, perfil).filter(r => dentro(r.cobertura, de) && dentro(r.cobertura, para));
}

export function mensagemSemRede(redes, perfil, de, para) {
    const lista = comPerfil(redes, perfil);
    if (!lista.length) return perfil ? `Nenhuma rede de ruas tem o perfil ${String(nomePerfil(perfil)).toLowerCase()}.` : 'Nenhuma rede de ruas neste navegador.';
    const naOrigem = lista.some(r => dentro(r.cobertura, de)), noDestino = lista.some(r => dentro(r.cobertura, para));
    if (naOrigem && noDestino) return 'A origem e o destino estão em redes de ruas diferentes: carregue uma rede que cubra os dois.';
    return MENSAGENS.ROUTE_OUTSIDE_COVERAGE;
}

/** Colunas da camada criada com a rota (nucleo/camadas-regras.js: campos) */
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

/** Números com vírgula ou ponto decimal: "-7,115000, -34,861000", "-7.115,-34.861", "-7,115; -34,861", "-7.1 -34.8" */
const COORDENADA = /^\s*(-?\d{1,3}(?:[.,]\d+)?)\s*°?\s*(?:;|,\s|\s+|,(?=-?\d))\s*(-?\d{1,3}(?:[.,]\d+)?)\s*°?\s*$/;

export function lerCoordenada(texto) {
    const m = COORDENADA.exec(String(texto ?? ''));
    if (!m) return null;
    const lat = Number(m[1].replace(',', '.')), lng = Number(m[2].replace(',', '.'));
    return sanearLugar({ lat, lng });
}

export function sanearLugar(v) {
    if (!v || typeof v !== 'object') return null;
    const lat = Number(v.lat), lng = Number(v.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
}

export const MAX_ENDERECOS = 50;

export function sanearEnderecos(lista) {
    const vistos = new Set();
    return (Array.isArray(lista) ? lista : []).map(e => {
        const p = sanearLugar(e), nome = String((e && e.nome) || '').trim().slice(0, 60);
        if (!p || !nome || vistos.has(nome.toLowerCase())) return null;
        vistos.add(nome.toLowerCase());
        return { id: /^[\w-]{1,40}$/.test(e.id || '') ? e.id : 'e' + vistos.size, nome, ...p };
    }).filter(Boolean).slice(0, MAX_ENDERECOS);
}

export function novoEndereco(nome, texto, lista) {
    const n = String(nome || '').trim();
    if (!n) throw new Error('Dê um nome ao endereço.');
    if (n.length > 60) throw new Error('Use até 60 caracteres no nome.');
    if ((lista || []).some(e => e.nome.toLowerCase() === n.toLowerCase())) throw new Error(`Já há um endereço "${n}".`);
    if ((lista || []).length >= MAX_ENDERECOS) throw new Error(`Cadastre até ${MAX_ENDERECOS} endereços.`);
    const p = lerCoordenada(texto);
    if (!p) throw new Error('Informe latitude e longitude em graus decimais, por exemplo -7,115000, -34,861000.');
    return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nome: n, ...p };
}

export function sugestoesDeRota(qual, texto, enderecos = []) {
    const q = normalizar(texto);
    const contem = (t) => !q || normalizar(t).includes(q);
    const lista = [];
    if (qual === 'origem' && contem('Meu local')) lista.push({ tipo: 'local', rotulo: 'Meu local', detalhe: 'A posição atual do GPS' });
    for (const e of sanearEnderecos(enderecos)) {
        if (contem(e.nome)) lista.push({ tipo: 'endereco', rotulo: e.nome, detalhe: `${formatNumberPt(e.lat, 6)}°, ${formatNumberPt(e.lng, 6)}°`, ponto: { lat: e.lat, lng: e.lng } });
    }
    lista.push({ tipo: 'mapa', rotulo: 'Marcar no mapa', detalhe: 'Toque no mapa para capturar o ponto' });
    return lista;
}

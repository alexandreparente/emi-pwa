import { RoadRouter, openRoadGraphBundle } from '../../vendor/roadgraph-router/index.js';

/**
 * Web Worker das rotas sem internet: o motor (roadgraph-router) roda aqui, fora da tela, para o cálculo não travar o mapa.
 * Cada rede de ruas (.efrb) chega como Blob (o arquivo guardado no IndexedDB) e é lida aos pedaços: o motor pede faixas de
 * bytes ("Range") e a função `leitor` responde fatiando o Blob, sem rede. Só os pedaços do caminho são lidos.
 * Mensagens (cada uma com `id`; a resposta traz o mesmo id e ok):
 *   { tipo: 'abrir', rede, arquivo }  → { perfis, perfil, tiles: [{ bounds }] }  (abre e guarda o motor da rede)
 *   { tipo: 'fechar', rede }          → {}
 *   { tipo: 'rota', rede, perfil, de: { lat, lng }, para: { lat, lng } } → { rota: { distanceMeters, durationSeconds,
 *     geometry, originSnap, destinationSnap } }
 * Erro: { ok: false, codigo (o do motor, ex.: NO_ROUTE), erro (texto) }.
 */
const redes = new Map();   // id → { arquivo, motor, perfis: Map(perfil → motor) }

/** fetch de mentira sobre o Blob: responde ao "Range: bytes=a-b" com a fatia (206); sem Range, o arquivo inteiro */
const leitorDe = (arquivo) => async (_url, init) => {
    const faixa = /bytes=(\d+)-(\d+)/.exec((init && init.headers && init.headers.Range) || '');
    if (!faixa) return new Response(arquivo, { status: 200 });
    const ini = Number(faixa[1]), fim = Math.min(Number(faixa[2]), arquivo.size - 1);
    return new Response(arquivo.slice(ini, fim + 1), { status: 206, headers: { 'Content-Range': `bytes ${ini}-${fim}/${arquivo.size}` } });
};

// o motor só lê pelo leitor quando o endereço termina em .efrb; o endereço em si não é usado
const ENDERECO = 'rede.efrb';

async function abrir({ rede, arquivo }) {
    const leitor = leitorDe(arquivo);
    const [motor, pacote] = await Promise.all([RoadRouter.open(ENDERECO, leitor), openRoadGraphBundle(ENDERECO, leitor)]);
    const perfis = motor.profiles.length ? motor.profiles : ['car'];
    redes.set(rede, { arquivo, motor, perfis: new Map() });
    return { perfis, perfil: motor.profile || perfis[0], tiles: pacote.tiles.map(t => ({ bounds: t.bounds })) };
}

function motorDo(rede, perfil) {
    const r = redes.get(rede);
    if (!r) throw new Error('rede de ruas não aberta');
    if (!perfil || perfil === r.motor.profile || r.motor.profiles.length < 2) return r.motor;
    if (!r.perfis.has(perfil)) r.perfis.set(perfil, r.motor.withProfile(perfil));
    return r.perfis.get(perfil);
}

async function rota({ rede, perfil, de, para }) {
    const res = await motorDo(rede, perfil).route(de, para);
    const { distanceMeters, durationSeconds, geometry, originSnap, destinationSnap } = res;
    return { rota: { distanceMeters, durationSeconds, geometry, originSnap, destinationSnap } };
}

self.onmessage = async ({ data }) => {
    try {
        let r = {};
        if (data.tipo === 'abrir') r = await abrir(data);
        else if (data.tipo === 'fechar') redes.delete(data.rede);
        else if (data.tipo === 'rota') r = await rota(data);
        else if (data.tipo !== 'pronto') throw new Error('mensagem desconhecida: ' + data.tipo);
        self.postMessage({ id: data.id, ok: true, ...r });
    } catch (e) {
        self.postMessage({ id: data.id, ok: false, codigo: (e && e.code) || '', erro: (e && e.message) || String(e) });
    }
};

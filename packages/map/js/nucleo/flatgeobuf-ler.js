import { DEF_GEO, defEpsg } from '#nucleo/raster/crs.js';
import { leituraDasColunas, propriedadesDaLeitura } from './camadas-regras.js';
import { colunaComTexto, normalizar } from './pesquisa-regras.js';

/**
 * Cola entre o app e a biblioteca flatgeobuf (vendor/flatgeobuf; ADR-0015) para a camada de consulta: o arquivo não vai
 * inteiro para a memória. O índice espacial do arquivo dá só as feições de uma área; a pesquisa lê o arquivo do começo ao
 * fim, feição por feição, e guarda só as achadas. Coordenadas no sistema do arquivo viram longitude e latitude WGS 84 pelo
 * proj4 (definição conhecida pelo código EPSG, nucleo/raster/crs.js, ou a WKT do arquivo). Recebe a biblioteca por
 * parâmetro (no app, catalogos/flatgeobuf.js; nos testes, a mesma, lida no Node). A `entrada` da biblioteca é o endereço do
 * arquivo (no app, o blob: do arquivo guardado, lido por trechos) ou os bytes (testes); a pesquisa recebe um ReadableStream.
 *   await cabecalhoFgb(lib, stream) → o cabeçalho do arquivo (HeaderMeta da biblioteca); lança se não é FlatGeobuf
 *   consultaDoCabecalho(h, arquivo) → { tipo, campos, consulta } da camada (camadas-regras.js); lança sem índice espacial
 *     ou com sistema de coordenadas desconhecido
 *   await lerArea(lib, entrada, consulta, [oeste, sul, leste, norte]) → feições GeoJSON da camada (id = posição no arquivo)
 *   await pesquisarArquivo(lib, stream, consulta, colunas, texto, limite, aceita?) → { total, achadas: [{ feicao, coluna, valor }] }
 *     (aceita(feição): só as que passam, ex. o filtro da camada)
 */
const TIPOS = { 1: 'ponto', 2: 'linha', 3: 'poligono', 4: 'ponto', 5: 'linha', 6: 'poligono' };
const TEXTO = new Set([2, 11, 12, 13, 14]);   // Bool, String, Json, DateTime, Binary; os demais tipos de coluna são números

const projecoes = new Map();
function projecao(def) {
    if (!projecoes.has(def)) {
        if (!globalThis.proj4) throw new Error('Biblioteca proj4 não carregada.');
        projecoes.set(def, globalThis.proj4(def, DEF_GEO));
    }
    return projecoes.get(def);
}

/** Coordenadas (aninhadas) de uma geometria, do sistema do arquivo para WGS 84 */
function converter(c, pr) {
    return typeof c[0] === 'number' ? pr.forward([c[0], c[1]]) : c.map(x => converter(x, pr));
}

export async function cabecalhoFgb(lib, stream) {
    let h = null;
    const it = lib.deserialize(stream, { headerMetaFn: (x) => { h = x; } });
    try { await it.next(); } catch (e) { throw new Error(/FlatGeobuf/i.test(e.message) ? 'O arquivo não é um FlatGeobuf.' : e.message); } finally { await it.return(); }
    if (!h) throw new Error('O arquivo não é um FlatGeobuf.');
    return h;
}

export function consultaDoCabecalho(h, arquivo) {
    if (!h.indexNodeSize) throw new Error('O FlatGeobuf não tem índice espacial; gere o arquivo de novo com o índice (no QGIS, a opção SPATIAL_INDEX, ligada por padrão).');
    const codigo = h.crs && h.crs.code;
    let def = null;
    if (codigo && codigo !== 4326) {
        def = defEpsg(codigo) || (h.crs.wkt || null);
        if (!def) throw new Error(`Sistema de coordenadas do FlatGeobuf não reconhecido (EPSG:${codigo}).`);
        try { projecao(def); } catch { throw new Error(`Sistema de coordenadas do FlatGeobuf não reconhecido (EPSG:${codigo}).`); }
    }
    const leitura = leituraDasColunas((h.columns || []).map(c => ({ nome: c.name, numero: !TEXTO.has(c.type) })));
    const e = h.envelope;
    let limites = null;
    if (e && e.length >= 4 && [...e].slice(0, 4).every(Number.isFinite)) {
        const pts = def ? [[e[0], e[1]], [e[2], e[1]], [e[2], e[3]], [e[0], e[3]]].map(p => projecao(def).forward(p)) : [[e[0], e[1]], [e[2], e[3]]];
        limites = [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
    }
    return { tipo: TIPOS[h.geometryType] || 'misto', campos: leitura.campos, consulta: { arquivo, def, leitura, total: h.featuresCount, limites } };
}

/** Feição da biblioteca → feição da camada (null sem geometria ou com coleção de geometrias) */
function feicaoDaConsulta(f, consulta) {
    const g = f.geometry;
    if (!g || !g.coordinates || g.type === 'GeometryCollection') return null;
    const geometry = consulta.def ? { type: g.type, coordinates: converter(g.coordinates, projecao(consulta.def)) } : { type: g.type, coordinates: g.coordinates };
    return { type: 'Feature', id: f.id, properties: propriedadesDaLeitura(consulta.leitura, f.properties), geometry };
}

/** Retângulo da área (WGS 84) no sistema do arquivo: os cantos e o meio dos lados, convertidos */
function retangulo([o, s, l, n], def) {
    if (!def) return { minX: o, minY: s, maxX: l, maxY: n };
    const pr = projecao(def), mx = (o + l) / 2, my = (s + n) / 2;
    const pts = [[o, s], [mx, s], [l, s], [l, my], [l, n], [mx, n], [o, n], [o, my]].map(p => pr.inverse(p));
    return { minX: Math.min(...pts.map(p => p[0])), minY: Math.min(...pts.map(p => p[1])), maxX: Math.max(...pts.map(p => p[0])), maxY: Math.max(...pts.map(p => p[1])) };
}

export async function lerArea(lib, entrada, consulta, area) {
    const saida = [];
    for await (const f of lib.deserialize(entrada, { rect: retangulo(area, consulta.def) })) {
        const x = feicaoDaConsulta(f, consulta);
        if (x) saida.push(x);
    }
    return saida;
}

export async function pesquisarArquivo(lib, stream, consulta, colunas, texto, limite = 50, aceita = () => true) {
    const q = normalizar(texto), achadas = [];
    let total = 0;
    if (!q) return { total, achadas };
    for await (const f of lib.deserialize(stream)) {
        const p = propriedadesDaLeitura(consulta.leitura, f.properties), col = colunaComTexto(p, colunas, q);
        if (!col || !aceita({ properties: p })) continue;
        const feicao = achadas.length < limite ? feicaoDaConsulta(f, consulta) : null;
        if (achadas.length < limite && !feicao) continue;
        total++;
        if (feicao) achadas.push({ feicao, coluna: col.nome, valor: String(p[col.nome]) });
    }
    return { total, achadas };
}

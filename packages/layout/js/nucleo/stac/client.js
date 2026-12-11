import { formatDataExtenso } from '#nucleo/geo/coordenadas-formato.js';

/**
 * Cliente STAC mínimo (STAC API: POST /search e GET /collections). Busca e descreve itens; a leitura dos pixels (COG) fica
 * em nucleo/raster/cog.js e a assinatura dos endereços (Planetary Computer), em assinatura.js. `fetchFn` é injetável para teste.
 * Da fonte (itens/stac/fontes.json ou serviço do usuário) vêm: `raiz`, `colecoes`, `ativos` (recurso RGB, em ordem de
 * preferência), `recursos` (os listados na janela de resultados; sem ela, todos), `miniatura` (recurso de prévia; se o item não o tiver, vale o padrão) e `campos` (propriedades de nuvens e cena).
 */

/** Recursos de prévia tentados depois do informado pela fonte: o padrão do STAC e o do Planetary Computer */
export const MINIATURAS_PADRAO = ['thumbnail', 'rendered_preview'];
export const ATIVOS_PADRAO = ['visual', 'TCI', 'rgb'];

/** O recurso é um GeoTIFF (pode ir para o mapa)? Pelo tipo declarado ou, sem ele, pela extensão do arquivo */
export const ehGeoTiff = (r) => !!r && (/tiff/i.test(r.tipo || '') || (!r.tipo && /\.tiff?(\?|$)/i.test(r.href || '')));

/** Tipo do recurso, para o rótulo: GeoTIFF, JPEG, PNG, XML, JSON… (pelo tipo declarado ou pela extensão) */
export function tipoRecurso(r) {
    if (ehGeoTiff(r)) return 'GeoTIFF';
    const t = (r.tipo || '').split(';')[0].split('/').pop() || ((r.href || '').split('?')[0].match(/\.([a-z0-9]{1,5})$/i) || [])[1] || '';
    return t.replace(/^(jpeg|jpg)$/i, 'JPEG').replace(/^x-/, '').toUpperCase().slice(0, 8);
}

/**
 * Recursos do item mostrados na janela de resultados: só os nomeados em `fonte.recursos` (sem diferenciar maiúsculas),
 * na ordem do item; sem a lista, todos.
 */
export function recursosVisiveis(item, fonte = {}) {
    const nomes = (fonte.recursos || []).map(n => String(n).toLowerCase());
    return nomes.length ? item.recursos.filter(r => nomes.includes(r.chave.toLowerCase())) : item.recursos;
}

/** Item já com o recurso escolhido como imagem do mapa (sem a lista de recursos, que não precisa ser guardada) */
export function itemComRecurso(item, r) {
    const { recursos, ...resto } = item;
    return { ...resto, ativo: { chave: r.chave, href: r.href, tipo: r.tipo || '' } };
}

const joinUrl = (raiz, p) => raiz.replace(/\/+$/, '') + '/' + p.replace(/^\/+/, '');

/** Normaliza um item STAC para o que o app usa */
export function normalizeItem(raw, fonte = {}) {
    const p = raw.properties || {};
    const campos = fonte.campos || {};
    const assets = raw.assets || {};
    const preferido = (fonte.ativos || ATIVOS_PADRAO).find(k => assets[k]);
    const previa = [fonte.miniatura, ...MINIATURAS_PADRAO].find(k => k && assets[k] && assets[k].href);
    return {
        id: raw.id,
        colecao: raw.collection || '',
        datetime: p.datetime || p.start_datetime || '',
        inicio: p.start_datetime || '',
        fim: p.end_datetime || '',
        nuvens: p[campos.nuvens || 'eo:cloud_cover'] ?? null,
        cena: p[campos.cena || 's2:product_uri'] || raw.id,
        bbox: raw.bbox || null,
        epsg: p['proj:epsg'] ?? null,
        codigo: p['proj:code'] || null,
        ativo: preferido ? { chave: preferido, href: assets[preferido].href, tipo: assets[preferido].type || '' } : null,
        miniatura: previa ? assets[previa].href : null,
        recursos: Object.entries(assets).filter(([, a]) => a && a.href).map(([k, a]) => ({ chave: k, href: a.href, tipo: a.type || '', titulo: a.title || '', ...bandaDoRecurso(a) }))
    };
}

/**
 * Bandas do recurso, para as composições (composicoes.js): nomes comuns (eo:bands do STAC 1.0 ou bands do 1.1) e
 * escala, deslocamento e nodata da primeira banda (raster:bands ou bands). Só devolve o que o recurso declara.
 */
export function bandaDoRecurso(a) {
    const out = {};
    const bandas = a['eo:bands'] || a.bands || [];
    const nomes = bandas.map(b => b.common_name || b['eo:common_name']).filter(Boolean);
    if (nomes.length) out.nomes = nomes;
    if (bandas.length === 1 && bandas[0].name) out.banda = String(bandas[0].name).slice(0, 30);   // designação do sensor: B08, OLI_B5, TM_B4
    const rb = (a['raster:bands'] || a.bands || [])[0] || {};
    if (Number.isFinite(rb.scale)) out.escala = rb.scale;
    if (Number.isFinite(rb.offset)) out.desloc = rb.offset;
    const nd = rb.nodata ?? a.nodata;
    if (Number.isFinite(nd)) out.nodata = nd;
    return out;
}

/**
 * Busca itens. @param {object} fonte entrada de itens/stac/fontes.json
 * @param {{bbox:number[], datetime?:string, colecoes?:string[], nuvensMax?:number, limite?:number}} q bbox = [oeste, sul, leste, norte]
 * @returns {Promise<object[]>} itens normalizados, mais recentes primeiro
 */
export async function searchItems(fonte, q, fetchFn = fetch, maxPaginas = 3) {
    const colecoes = (q.colecoes && q.colecoes.length ? q.colecoes : fonte.colecoes) || [];
    if (!colecoes.length) throw new Error('Informe ao menos uma coleção STAC');
    const body = { collections: colecoes, bbox: q.bbox, limit: q.limite || 50 };
    if (q.datetime) body.datetime = q.datetime;
    if (q.nuvensMax != null) body.query = { 'eo:cloud_cover': { lte: q.nuvensMax } };
    const itens = [];
    let url = joinUrl(fonte.raiz, 'search'), init = { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/geo+json, application/json' }, body: JSON.stringify(body) };
    for (let pg = 0; pg < maxPaginas && url; pg++) {
        const r = await fetchFn(url, init);
        if (!r.ok) throw new Error('STAC respondeu HTTP ' + r.status);
        const j = await r.json();
        (j.features || []).forEach(f => itens.push(normalizeItem(f, fonte)));
        const next = (j.links || []).find(l => l.rel === 'next');
        if (!next) break;
        if ((next.method || 'GET').toUpperCase() === 'POST') {
            url = next.href;
            init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next.merge ? { ...body, ...next.body } : (next.body || body)) };
        } else { url = next.href; init = { headers: { Accept: 'application/json' } }; }
    }
    return itens.sort((a, b) => String(b.datetime).localeCompare(String(a.datetime)));
}

/**
 * Banda como o sensor a chama, para a legenda: o nome de `eo:bands` sem o prefixo do instrumento e sem o zero à
 * esquerda (B08 → B8, OLI_B5 → B5, TM_B4 → B4); sem ele, a chave do recurso.
 */
export const rotuloBanda = (f) => String(f.banda || f.chave || '').replace(/^[A-Za-z]+_(?=B)/, '').replace(/^B0(\d)/, 'B$1');

/** "B8, B4 e B3": bandas usadas pela composição, na ordem da receita (R, G, B ou a ordem da fórmula) */
export function bandasUsadas(composicao) {
    const r = [...new Set(Object.values(composicao.fontes || {}).map(rotuloBanda).filter(Boolean))];
    return r.length > 1 ? r.slice(0, -1).join(', ') + ' e ' + r[r.length - 1] : r.join('');
}

/**
 * Valores para a legenda da imagem: {data}, {periodo}, {cena}, {fonte} e {produto}. {produto} diz o que a imagem mostra
 * quando não é o recurso como veio do provedor, já com a vírgula na frente, e as bandas usadas:
 * ", composição Falsa cor (NIR, vermelho, verde) das bandas B8, B4 e B3", ", índice NDVI das bandas B8 e B4",
 * ", diferença dNBR do índice NBR (área queimada) das bandas B8 e B12" (par ligado, `item.par`); vazio para imagem e banda.
 */
export function legendaValores(item, fonte = {}) {
    const data = formatDataExtenso(item.datetime);
    const periodo = item.inicio && item.fim ? `${formatDataExtenso(item.inicio)} a ${formatDataExtenso(item.fim)}` : '';
    // Item com início e fim diferentes é composição/mosaico: não há "data de aquisição" única
    const composto = item.inicio && item.fim && item.inicio.slice(0, 10) !== item.fim.slice(0, 10);
    const c = item.composicao;
    const bandas = c ? bandasUsadas(c) : '';
    const produto = !c ? '' : (item.par ? `, diferença ${item.ativo.chave} do índice ${c.nome}` : c.tipo === 'indice' ? `, índice ${c.nome}` : `, composição ${c.nome}`)
        + (bandas ? ` das bandas ${bandas}` : '');
    return { data: composto ? periodo : data, periodo, cena: item.cena, fonte: fonte.descricao || 'Imagem de satélite', produto };
}

/** Substitui {chave} em um texto; chaves desconhecidas ficam vazias */
export const preencher = (tpl, vals) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vals[k] ?? ''));

/**
 * Coleções do catálogo (GET /collections, com paginação por link next) que têm imagem já em RGB: as que declaram, em
 * `item_assets`, um dos ativos da fonte (padrão: visual, TCI, rgb). Coleções sem `item_assets` não entram, porque
 * não dá para saber se têm ativo RGB.
 * @returns {Promise<{id:string, titulo:string, ativo:string}[]>} ordenadas pelo id
 */
export async function listarColecoes(fonte, fetchFn = fetch, maxPaginas = 10) {
    const ativos = fonte.ativos || ATIVOS_PADRAO;
    const out = [];
    let url = joinUrl(fonte.raiz, 'collections');
    for (let pg = 0; pg < maxPaginas && url; pg++) {
        const r = await fetchFn(url, { headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error('STAC respondeu HTTP ' + r.status);
        const j = await r.json();
        (j.collections || []).forEach(c => {
            const chave = ativos.find(k => c.item_assets && c.item_assets[k]);
            if (c.id && chave) out.push({ id: c.id, titulo: c.title || '', ativo: chave });
        });
        const next = (j.links || []).find(l => l.rel === 'next');
        url = next ? next.href : null;
    }
    return out.sort((a, b) => a.id.localeCompare(b.id));
}

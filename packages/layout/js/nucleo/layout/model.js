/**
 * Modelos de layout (JSON v2, baseado em blocos): herança por `extends`,
 * validação e leitura do catálogo. Puro: quem lê os arquivos (fetch) é injetado, então os testes rodam no Node.
 *
 * { versao: 2, id, nome (nome de exibição do modelo), pagina: { tamanho, orientacao, margens: {s,i,e,d}, grade: {dx,dy,visivel,snap} },
 *   blocos: [{ id, tipo, x, y, w, h, props }],   // a ordem da lista é a ordem de sobreposição (o último fica por cima)
 *   textos, campos, legenda, legendaImagem, referencia, fontes, rodape, tabela }
 */
import { PAGINAS, TIPOS } from '../blocos/tipos.js';
export { PAGINAS };
export const FORMATOS = ['lat-dms', 'lon-dms', 'utm'];
export const VERSAO_MODELO = 2;
export const MAX_BLOCOS = 60;
export const MAX_PAGINAS = 20;
/** Mapas por modelo: o card Imagens guarda até 10 imagens, uma por posição de mapa */
export const MAX_MAPAS = 10;
export const GRADE_PADRAO_PAGINA = { dx: 2, dy: 2, visivel: true, snap: true };
export const MARGENS_PADRAO = { s: 10, i: 10, e: 10, d: 10 };

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Mescla `over` sobre `base`: objetos se fundem; vetores, valores e null substituem */
export function deepMerge(base, over) {
    if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
    const out = { ...base };
    Object.keys(over).forEach(k => { out[k] = isObj(base[k]) && isObj(over[k]) ? deepMerge(base[k], over[k]) : over[k]; });
    return out;
}

/** Resolve a herança. @param {(id:string)=>Promise<object>|object} load devolve o JSON bruto de um modelo pelo id */
export async function resolveModelo(raw, load, depth = 0) {
    if (depth > 5) throw new Error('Herança de modelos profunda demais (ciclo?)');
    if (!raw.extends) return structuredClone(raw);
    const base = await resolveModelo(await load(raw.extends), load, depth + 1);
    const { extends: _e, ...rest } = raw;
    return deepMerge(base, rest);
}

/** Margens da página (mm), com o padrão nas que faltam */
export const margensDe = (pagina) => ({ ...MARGENS_PADRAO, ...((pagina && pagina.margens) || {}) });
export const gradeDe = (pagina) => ({ ...GRADE_PADRAO_PAGINA, ...((pagina && pagina.grade) || {}) });

/** Dimensões da página em mm, já com a orientação */
export function pageDims(pagina) {
    const [w, h] = PAGINAS[pagina.tamanho] || [0, 0];
    return pagina.orientacao === 'paisagem' ? { w: h, h: w } : { w, h };
}

/** Área útil entre as margens: { x, y, w, h } */
export function areaUtil(pagina) {
    const d = pageDims(pagina), m = margensDe(pagina);
    return { x: m.e, y: m.s, w: d.w - m.e - m.d, h: d.h - m.s - m.i };
}

/** Próximo id livre para um tipo (mapa-1, mapa-2…) e nome padrão (“Mapa 2”) */
export function novoId(blocos, tipo) {
    let n = 1; const ids = new Set(blocos.map(b => b.id));
    while (ids.has(`${tipo}-${n}`)) n++;
    return `${tipo}-${n}`;
}
export function novoNome(blocos, tipo) {
    const base = TIPOS[tipo].nome.split(' ')[0] === 'Mapa' ? (tipo === 'mapa' ? 'Mapa' : 'Localização') : TIPOS[tipo].nome;
    const usados = new Set(blocos.map(b => b.props && b.props.nome));
    let n = 1; while (usados.has(`${base} ${n}`)) n++;
    return `${base} ${n}`;
}

/** Cria um bloco do tipo, com o tamanho padrão, dentro da área útil */
export function criarBloco(blocos, tipo, pagina, pos) {
    const def = TIPOS[tipo], u = areaUtil(pagina);
    const w = Math.min(def.padrao.w, u.w), h = Math.min(def.padrao.h, u.h);
    const props = structuredClone(def.padrao.props || {});
    if (def.esquema.some(e => e.k === 'nome')) props.nome = novoNome(blocos, tipo);
    if (tipo === 'mapa') props.ordem = blocos.filter(b => b.tipo === 'mapa').length + 1;   // o mapa novo é o último da ordem
    const x = Math.min(Math.max(pos ? pos.x : u.x, u.x), u.x + u.w - w), y = Math.min(Math.max(pos ? pos.y : u.y, u.y), u.y + u.h - h);
    return { id: novoId(blocos, tipo), tipo, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, w, h, props };
}

/** Nome mostrado de um bloco na lista e na tela */
export const rotuloBloco = (b) => (b.props && b.props.nome) || (TIPOS[b.tipo] ? TIPOS[b.tipo].nome : b.tipo);

/** Confere o modelo resolvido. @returns {string[]} problemas (vazio = válido) */
export function validateModelo(m) {
    const p = [];
    const num = (v, nome, min = 0) => { if (typeof v !== 'number' || !isFinite(v) || v < min) p.push(`${nome} deve ser um número ≥ ${min}`); };
    if (!isObj(m)) return ['o modelo não é um objeto'];
    if (m.versao !== VERSAO_MODELO) p.push('versao deve ser 2');
    if (!/^[a-z0-9_-]+$/.test(m.id || '')) p.push('id inválido (use a-z, 0-9, _ e -)');
    if (typeof m.nome !== 'string' || !m.nome.trim() || m.nome.length > 60) p.push('nome do modelo ausente (até 60 caracteres)');
    if (m.categoria !== undefined && (typeof m.categoria !== 'string' || m.categoria.length > 60)) p.push('categoria deve ser um texto de até 60 caracteres');
    if (m.descricao !== undefined && (typeof m.descricao !== 'string' || m.descricao.length > 400)) p.push('descricao deve ser um texto de até 400 caracteres');
    if (Array.isArray(m.blocos) && m.mapas !== undefined && m.mapas !== m.blocos.filter(b => b && b.tipo === 'mapa').length) p.push('mapas não confere com a quantidade de blocos de mapa');
    if (!isObj(m.pagina) || !PAGINAS[m.pagina.tamanho]) p.push('pagina.tamanho deve ser A0, A1, A2, A3 ou A4');
    else {
        if (!['retrato', 'paisagem'].includes(m.pagina.orientacao)) p.push('pagina.orientacao deve ser retrato ou paisagem');
        const mg = margensDe(m.pagina);
        ['s', 'i', 'e', 'd'].forEach(k => num(mg[k], 'pagina.margens.' + k, 0));
        const g = gradeDe(m.pagina); num(g.dx, 'pagina.grade.dx', 0.5); num(g.dy, 'pagina.grade.dy', 0.5);
    }
    const d = isObj(m.pagina) ? pageDims(m.pagina) : { w: 0, h: 0 };
    const pids = new Set(['principal']);
    if (m.paginas !== undefined) {
        if (!Array.isArray(m.paginas) || m.paginas.length > MAX_PAGINAS) p.push(`paginas deve ser uma lista de até ${MAX_PAGINAS} páginas`);
        else m.paginas.forEach((pg, i) => {
            if (!isObj(pg) || !/^[A-Za-z0-9_-]+$/.test(pg.id || '') || pids.has(pg.id)) p.push(`página ${i + 2}: id inválido ou repetido`);
            else pids.add(pg.id);
            if (!isObj(pg) || typeof pg.nome !== 'string' || !pg.nome.trim() || pg.nome.length > 40) p.push(`página ${i + 2}: nome ausente (até 40 caracteres)`);
        });
    }
    if (!Array.isArray(m.blocos)) p.push('blocos deve ser uma lista');
    else {
        if (m.blocos.length > MAX_BLOCOS) p.push(`blocos: no máximo ${MAX_BLOCOS}`);
        const ids = new Set(), unicos = new Set();
        m.blocos.forEach((b, i) => {
            const nome = `bloco ${i + 1}`;
            if (!isObj(b)) { p.push(`${nome} inválido`); return; }
            if (!/^[A-Za-z0-9_-]+$/.test(b.id || '')) p.push(`${nome}: id inválido`);
            if (ids.has(b.id)) p.push(`${nome}: id repetido (${b.id})`);
            ids.add(b.id);
            if (!TIPOS[b.tipo]) { p.push(`${nome}: tipo desconhecido (${b.tipo})`); return; }
            if (TIPOS[b.tipo].unico) { if (unicos.has(b.tipo)) p.push(`${TIPOS[b.tipo].nome}: só pode haver um bloco deste tipo`); unicos.add(b.tipo); }
            if (b.pagina !== undefined && !pids.has(b.pagina)) p.push(`${nome}: página inexistente (${b.pagina})`);
            ['x', 'y'].forEach(k => num(b[k], `${nome}.${k}`, 0));
            ['w', 'h'].forEach(k => num(b[k], `${nome}.${k}`, 1));
            if (b.x + b.w > d.w + 0.01 || b.y + b.h > d.h + 0.01) p.push(`${rotuloBloco(b)} ultrapassa a página (${d.w}×${d.h} mm)`);
            if (b.props !== undefined && !isObj(b.props)) p.push(`${nome}.props deve ser um objeto`);
        });
        p.push(...problemasOrdemMapas(m.blocos));
    }
    const ids = new Set();
    (m.campos || []).forEach(c => {
        if (!/^[A-Za-z][\w]*$/.test(c.id || '')) p.push('campo com id inválido');
        if (ids.has(c.id)) p.push(`campo repetido: ${c.id}`);
        ids.add(c.id);
        if (c.origem && !['centroide', 'area', 'municipio'].includes(c.origem)) p.push(`campo ${c.id}: origem desconhecida`);
    });
    if (m.tabela) {
        if (!m.tabela.colunas || !m.tabela.colunas.length) p.push('tabela.colunas vazio');
        (m.tabela.colunas || []).forEach(c => { if (c.fmt && !FORMATOS.includes(c.fmt)) p.push(`tabela: formato desconhecido ${c.fmt}`); });
        num(m.tabela.alturaLinha, 'tabela.alturaLinha', 1);
    }
    return p;
}

/** Modelos de um tipo de bloco, na ordem da lista */
export const blocosDo = (m, tipo) => (m.blocos || []).filter(b => b.tipo === tipo);

/** Ordem do bloco mapa (props.ordem: 1 = recebe a 1ª imagem do card Imagens) */
export const ordemDoMapa = (b) => (b && b.props ? b.props.ordem : undefined);

/**
 * Blocos de mapa na ordem do modelo (props.ordem, de 1 a n). A ordem é a das imagens: a imagem k do card Imagens vai
 * para o mapa de ordem k. É independente da posição na lista de blocos, que é a sobreposição.
 */
export const mapasEmOrdem = (m) => blocosDo(m, 'mapa').slice().sort((a, b) => ordemDoMapa(a) - ordemDoMapa(b));

/**
 * Mapa principal do modelo: o de ordem 1. Dá o enquadramento das buscas de imagens e é a referência geográfica do
 * GeoPDF (sempre georreferenciado, e em primeiro). null se o modelo não tem mapa.
 */
export const mapaPrincipal = (m) => (m ? mapasEmOrdem(m)[0] : null) || null;

/** A ordem dos mapas vai de 1 a n, sem repetir nem pular; no máximo MAX_MAPAS mapas */
function problemasOrdemMapas(blocos) {
    const mapas = blocos.filter(b => isObj(b) && b.tipo === 'mapa'), p = [];
    if (mapas.length > MAX_MAPAS) p.push(`mapas: no máximo ${MAX_MAPAS}`);
    const ordens = mapas.map(ordemDoMapa);
    mapas.forEach((b, i) => { if (!Number.isInteger(ordens[i]) || ordens[i] < 1 || ordens[i] > mapas.length) p.push(`${rotuloBloco(b)}: a ordem do mapa deve ser um número inteiro de 1 a ${mapas.length}`); });
    const repetidas = [...new Set(ordens.filter((o, i) => ordens.indexOf(o) !== i))];
    if (repetidas.length) p.push(`mapas: ordem repetida (${repetidas.join(', ')}); cada mapa tem uma ordem diferente, de 1 a ${mapas.length}`);
    return p;
}

/**
 * Lê o catálogo: modelos.json + cada arquivo. O nome de exibição é o `nome` de cada arquivo; modelos.json só lista { id, arquivo }. Modelos inválidos são ignorados e vão para `avisos`.
 * @param {(path:string)=>Promise<object>} getJson lê um JSON relativo a itens/modelos/
 * @returns {Promise<{padrao:string, modelos:object[], avisos:string[]}>}
 */
export async function loadCatalogoModelos(getJson) {
    const idx = await getJson('modelos.json');
    const arquivos = new Map((idx.modelos || []).map(e => [e.id, e.arquivo]));
    arquivos.set('base', '_modelo.json');
    const load = (id) => { const a = arquivos.get(id); if (!a) throw new Error('modelo base inexistente: ' + id); return getJson(a); };
    const modelos = [], avisos = [];
    for (const e of idx.modelos || []) {
        try {
            const m = await resolveModelo(await load(e.id), load);
            const prob = validateModelo(m);
            if (prob.length) avisos.push(`${e.id}: ${prob.join('; ')}`);
            else modelos.push(m);
        } catch (err) { avisos.push(`${e.id}: ${err.message}`); }
    }
    return { padrao: idx.padrao, modelos, avisos };
}

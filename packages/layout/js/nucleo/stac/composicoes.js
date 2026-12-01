import { analisarFormula } from '../raster/expressao.js';
import { ehGeoTiff } from './client.js';

/**
 * Composições coloridas e índices feitos com as bandas de um item STAC (receitas de itens/stac/composicoes.json e de
 * Configurações > Composições). Uma receita é:
 *   { id, nome, tipo: 'rgb', bandas: ['nir', 'red', 'green'] }                       composição colorida (R, G, B)
 *   { id, nome, tipo: 'indice', formula: '(nir - red) / (nir + red)', min, max, cores } índice pintado numa rampa
 *     + diferenca: { min, max, cores }   (opcional) o índice também forma a diferença de duas datas (dNBR, dNDVI): antes − depois,
 *                                         pintada nesta segunda rampa (nucleo/layout/imagens.js forma os pares; ver `combinarDiferenca`)
 * As bandas são chamadas pelo nome comum do STAC (eo:common_name: blue, green, red, nir, swir16…) ou pela chave do
 * recurso (B08). Quando o item não tem a banda pedida, valem os nomes equivalentes (`equivalencias` de
 * itens/stac/composicoes.json, ex.: nir → nir08, o infravermelho próximo do Landsat). O item normalizado (client.js) traz em cada recurso `nomes`, `banda` (B08, OLI_B5), `escala`, `desloc` e `nodata`.
 * Os pixels são combinados em nucleo/raster/composicao.js.
 */

export const TIPOS_COMPOSICAO = ['rgb', 'indice'];
const NOME_BANDA = /^[A-Za-z_][A-Za-z0-9_]{0,30}$/;
const COR = /^#[0-9a-f]{6}$/i;
const MAX_CORES = 8;

/** Nomes das bandas que a receita usa */
export function bandasDaReceita(r) {
    if (r.tipo === 'rgb') return [...new Set(r.bandas || [])];
    const f = analisarFormula(r.formula);
    return f.ok ? f.nomes : [];
}

/** Mínimo, máximo e cores de uma rampa: { valor: { min, max, cores } } ou { erro } (`onde` completa a mensagem) */
function validarFaixa(r, onde) {
    const min = Number(r.min), max = Number(r.max);
    if (r.min === '' || r.max === '' || !Number.isFinite(min) || !Number.isFinite(max) || min >= max) return { erro: `O mínimo${onde} deve ser menor que o máximo.` };
    const cores = (Array.isArray(r.cores) ? r.cores : String(r.cores || '').split(/[\s,;]+/)).map(c => String(c).trim()).filter(Boolean);
    if (cores.length < 2 || cores.length > MAX_CORES) return { erro: `Informe de 2 a ${MAX_CORES} cores${onde}.` };
    const ruim = cores.find(c => !COR.test(c));
    if (ruim) return { erro: `Cor inválida${onde}: "${ruim}" (use #rrggbb).` };
    return { valor: { min, max, cores: cores.map(c => c.toLowerCase()) } };
}

/**
 * Confere e limpa uma receita (do usuário ou do aplicativo). Devolve { ok, erro?, receita? }.
 * `min` e `max` valem só para índices; as cores, de 2 a 8, em #rrggbb. `diferenca`, só em índices, tem a mesma forma.
 */
export function validarReceita(r = {}) {
    const nome = String(r.nome || '').trim().slice(0, 60);
    const id = String(r.id || '').trim().slice(0, 60) || nome.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!nome) return { ok: false, erro: 'Informe o nome da composição.' };
    if (r.tipo === 'rgb') {
        const bandas = (r.bandas || []).map(b => String(b || '').trim());
        if (bandas.length !== 3 || bandas.some(b => !b)) return { ok: false, erro: 'Informe as três bandas (R, G e B).' };
        const ruim = bandas.find(b => !NOME_BANDA.test(b));
        if (ruim) return { ok: false, erro: `Banda inválida: "${ruim}" (use letras, números e _).` };
        return { ok: true, receita: { id, nome, tipo: 'rgb', bandas } };
    }
    if (r.tipo === 'indice') {
        const f = analisarFormula(r.formula);
        if (!f.ok) return { ok: false, erro: f.erro };
        const faixa = validarFaixa(r, '');
        if (faixa.erro) return { ok: false, erro: faixa.erro };
        const receita = { id, nome, tipo: 'indice', formula: String(r.formula).trim(), ...faixa.valor };
        if (r.diferenca) {
            const d = validarFaixa(r.diferenca, ' da diferença');
            if (d.erro) return { ok: false, erro: d.erro };
            receita.diferenca = d.valor;
        }
        return { ok: true, receita };
    }
    return { ok: false, erro: 'Tipo de composição inválido.' };
}

/** Recurso (GeoTIFF de uma banda) do item para o nome: pelo nome comum e, sem ele, pela chave (sem diferenciar maiúsculas) */
export function recursoDaBanda(item, nome) {
    const n = String(nome).toLowerCase();
    const tifs = (item.recursos || []).filter(ehGeoTiff);
    return tifs.find(r => r.nomes && r.nomes.length === 1 && r.nomes[0].toLowerCase() === n)
        || tifs.find(r => r.chave.toLowerCase() === n) || null;
}

/**
 * Recurso da banda `nome` ou, sem ele, do primeiro nome equivalente que o item tiver.
 * @param {Object<string,string[]>} equivalencias nome (minúsculo) → nomes alternativos, em ordem de preferência
 */
export function recursoEquivalente(item, nome, equivalencias = {}) {
    for (const n of [nome, ...(equivalencias[String(nome).toLowerCase()] || [])]) {
        const r = recursoDaBanda(item, n);
        if (r) return r;
    }
    return null;
}

/**
 * Receitas que o item permite (todas as bandas encontradas, direto ou por equivalência), cada uma com o recurso de
 * cada banda (pela chave do nome usado na receita: a fórmula com `nir` recebe a banda `nir08` do Landsat).
 * @returns {{receita:object, fontes:Object<string,{chave,banda,href,escala,desloc,nodata}>}[]}  (`banda`: designação do sensor, B08, OLI_B5)
 */
export function receitasDisponiveis(item, receitas = [], equivalencias = {}) {
    const out = [];
    for (const receita of receitas) {
        const nomes = bandasDaReceita(receita);
        if (!nomes.length) continue;
        const fontes = {};
        for (const n of nomes) {
            const r = recursoEquivalente(item, n, equivalencias);
            if (!r) break;
            fontes[n] = { chave: r.chave, banda: r.banda || r.chave, href: r.href, escala: r.escala ?? 1, desloc: r.desloc ?? 0, nodata: r.nodata ?? null };
        }
        if (Object.keys(fontes).length === nomes.length) out.push({ receita, fontes });
    }
    return out;
}

/** Item com a composição como imagem do mapa (sem a lista de recursos); `ativo.chave` é o nome da receita */
export function itemComComposicao(item, { receita, fontes }) {
    const { recursos, ...resto } = item;
    const primeira = fontes[bandasDaReceita(receita)[0]];
    return { ...resto, ativo: { chave: receita.nome, href: primeira.href, tipo: 'composicao' }, composicao: { ...receita, fontes } };
}

/**
 * Rampas de cores do catálogo (itens/rampas/rampas.json): { id, nome, tipo: 'sequencial'|'divergente', cores }.
 * As receitas do catálogo citam a rampa pelo id (`rampa`, também em `diferenca`); esta função troca o id pelas cores,
 * que é a forma que o resto do código usa (e a que as receitas do usuário guardam). Rampa desconhecida fica sem cores
 * (a validação recusa a receita).
 */
export function resolverRampas(receitas = [], rampas = []) {
    const cores = (id) => (rampas.find(r => r.id === id) || {}).cores;
    const trocar = (o) => {
        if (!o || o.rampa === undefined) return o;
        const { rampa, ...resto } = o;
        return { ...resto, cores: cores(rampa) };
    };
    return receitas.map(r => r.diferenca ? { ...trocar(r), diferenca: trocar(r.diferenca) } : trocar(r));
}

/** Rampa do catálogo com estas cores (mesma sequência, sem diferenciar maiúsculas) ou null */
export function rampaDasCores(rampas = [], cores = []) {
    const chave = (cs) => (cs || []).map(c => String(c).toLowerCase()).join(',');
    return rampas.find(r => chave(r.cores) === chave(cores)) || null;
}

/** Rampa padrão de um uso: a primeira 'sequencial' para o índice, a primeira 'divergente' para a diferença */
export const rampaPadrao = (rampas = [], tipo = 'sequencial') => rampas.find(r => r.tipo === tipo) || rampas[0] || null;

/** Texto curto das bandas: "nir, red, green" ou a fórmula */
export const resumoReceita = (r) => r.tipo === 'rgb' ? `R ${r.bandas[0]} · G ${r.bandas[1]} · B ${r.bandas[2]}` : r.formula;

/** A receita forma a diferença de duas datas? */
export const permiteDiferenca = (r) => !!(r && r.tipo === 'indice' && r.diferenca);

/** Nome da diferença: "d" + nome da receita até o primeiro espaço ou parêntese (NDVI → dNDVI, "NBR (área queimada)" → dNBR) */
export const nomeDiferenca = (r) => 'd' + String(r.nome).split(/[\s(]/)[0];

import { colunasDe, valorColuna } from './camadas-regras.js';
import { normalizar } from './pesquisa-regras.js';

/**
 * Filtro da camada (regras, sem tela): a tabela de atributos e o mapa mostram só as feições que passam. Guardado com a
 * camada: c.filtro = { ligado, regras: [{ coluna, regra, valor, condicao }] }. Cada regra compara uma coluna (das de
 * colunasDe: Nome, Observação e as do arquivo ou criadas) com o valor; a condição ('e' ou 'ou') liga a regra à anterior, e
 * as regras valem na ordem da lista, da primeira à última (a condição da primeira não conta): A E B OU C = (A e B) ou C.
 * Texto sem diferenciar maiúsculas nem acentos; número pelo valor (vírgula ou ponto decimal); célula vazia não passa nas
 * regras de número.
 *   REGRAS_TEXTO, REGRAS_NUMERO: { regra: rótulo }
 *   novaRegra(coluna, tipo, regra, valor, condicao) → regra pronta (o valor do número já convertido); lança com o motivo
 *   sanearFiltro(filtro, colunas) → filtro válido para as colunas (regras de colunas que saíram caem; sem regras, desligado)
 *   filtroAtivo(c) → o filtro vale (ligado e com regras)?
 *   passaNoFiltro(f, filtro, colunas) → a feição passa?
 *   textoRegra(regra, colunas) → "Município contém são"
 *   criterioDe(c) → (feição) → passa no filtro da camada? (sem filtro ativo, todas passam)
 * Funções puras.
 */
export const REGRAS_TEXTO = { contem: 'contém', igual: 'igual a', diferente: 'diferente de', vazio: 'vazio' };
export const REGRAS_NUMERO = { eq: '=', ne: '≠', gt: '>', ge: '≥', lt: '<', le: '≤' };
export const CONDICOES = { e: 'E', ou: 'OU' };

const regrasDe = (tipo) => (tipo === 'numero' ? REGRAS_NUMERO : REGRAS_TEXTO);

export function novaRegra(coluna, tipo, regra, valor, condicao = 'e') {
    if (!regrasDe(tipo)[regra]) throw new Error('Escolha a regra.');
    let v = '';
    if (regra !== 'vazio') {
        if (String(valor ?? '').trim() === '') throw new Error('Digite o valor.');
        v = tipo === 'numero' ? valorColuna('numero', valor) : String(valor).trim();
    }
    return { coluna, regra, valor: v, condicao: condicao === 'ou' ? 'ou' : 'e' };
}

export function sanearFiltro(filtro, colunas) {
    const tipos = new Map(colunas.map(c => [c.nome, c.tipo]));
    const regras = (filtro && Array.isArray(filtro.regras) ? filtro.regras : []).filter(r => r && tipos.has(r.coluna) && regrasDe(tipos.get(r.coluna))[r.regra]
        && (r.regra === 'vazio' || (tipos.get(r.coluna) === 'numero' ? Number.isFinite(r.valor) : typeof r.valor === 'string' && r.valor !== '')))
        .map(r => ({ coluna: r.coluna, regra: r.regra, valor: r.regra === 'vazio' ? '' : r.valor, condicao: r.condicao === 'ou' ? 'ou' : 'e' }));
    return { ligado: !!(filtro && filtro.ligado) && regras.length > 0, regras };
}

export const filtroAtivo = (c) => !!(c && c.filtro && c.filtro.ligado && c.filtro.regras && c.filtro.regras.length);

function passaNaRegra(p, r, tipo) {
    const v = p[r.coluna];
    if (tipo === 'numero') {
        const n = typeof v === 'number' ? v : v === '' || v === null || v === undefined ? NaN : Number(String(v).replace(',', '.'));
        if (!Number.isFinite(n)) return false;
        return { eq: n === r.valor, ne: n !== r.valor, gt: n > r.valor, ge: n >= r.valor, lt: n < r.valor, le: n <= r.valor }[r.regra];
    }
    const t = normalizar(v), q = normalizar(r.valor);
    return { contem: t.includes(q), igual: t === q, diferente: t !== q, vazio: t === '' }[r.regra];
}

export function passaNoFiltro(f, filtro, colunas) {
    if (!filtro || !filtro.ligado || !filtro.regras.length) return true;
    const p = (f && f.properties) || {}, tipo = (nome) => (colunas.find(c => c.nome === nome) || {}).tipo;
    return filtro.regras.reduce((acc, r, i) => {
        const ok = passaNaRegra(p, r, tipo(r.coluna));
        return i === 0 ? ok : r.condicao === 'ou' ? acc || ok : acc && ok;
    }, true);
}

export function textoRegra(r, colunas) {
    const col = colunas.find(c => c.nome === r.coluna), tipo = col ? col.tipo : 'texto';
    const valor = r.regra === 'vazio' ? '' : ' ' + (tipo === 'numero' ? String(r.valor).replace('.', ',') : r.valor);
    return `${col ? col.rotulo : r.coluna} ${regrasDe(tipo)[r.regra]}${valor}`;
}

export function criterioDe(c) {
    if (!filtroAtivo(c)) return () => true;
    const cols = colunasDe(c);
    return (f) => passaNoFiltro(f, c.filtro, cols);
}

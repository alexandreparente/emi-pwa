import { semAcento } from './texto.js';
/**
 * "Dados" do layout: lista de { rotulo, valor, bloco } que compõe os blocos Dados, Caracterização e CAR do modelo.
 * O catálogo (itens/dados/dados.json + itens do usuário) oferece rótulos { rotulo, bloco, opcoes }.
 */
export const BLOCOS_DADOS = [
    { id: 'dados', rotulo: 'Dados' },
    { id: 'caracterizacao', rotulo: 'Caracterização da área' },
    { id: 'car', rotulo: 'Dados do CAR' }
];

const plain = semAcento;

/** Valida o dados.json: itens { rotulo, bloco, opcoes[] } com rótulo único; bloco inválido vira "dados" */
export function parseDadosList(cfg) {
    const list = Array.isArray(cfg && cfg.dados) ? cfg.dados : [];
    const seen = new Set(), out = [];
    list.forEach(d => {
        const rotulo = d && typeof d.rotulo === 'string' ? d.rotulo.replace(/\s+/g, ' ').trim() : '';
        if (!rotulo || seen.has(plain(rotulo))) return;
        seen.add(plain(rotulo));
        const bloco = BLOCOS_DADOS.some(b => b.id === d.bloco) ? d.bloco : 'dados';
        const opcoes = Array.isArray(d.opcoes) ? d.opcoes.map(o => String(o).trim()).filter(Boolean) : [];
        out.push({ rotulo, bloco, opcoes, padrao: d.padrao === true });
    });
    return out;
}

/** Item do catálogo com o rótulo informado (sem acento nem caixa), ou null */
export function acharDado(rotulo, catalogo) {
    const t = plain(rotulo);
    return t ? (catalogo || []).find(d => plain(d.rotulo) === t) || null : null;
}

/** Acrescenta o dado; se o rótulo já existe na lista, troca o valor. Devolve 'adicionado' ou 'atualizado' */
export function inserirDado(lista, { rotulo, valor, bloco }) {
    const i = lista.findIndex(d => plain(d.rotulo) === plain(rotulo));
    if (i >= 0) { lista[i] = { rotulo: lista[i].rotulo, valor, bloco: lista[i].bloco }; return 'atualizado'; }
    lista.push({ rotulo, valor, bloco });
    return 'adicionado';
}

/** Dados de um bloco, na ordem da lista */
export const dadosDoBloco = (lista, bloco) => (lista || []).filter(d => d.bloco === bloco && (d.valor || d.auto));

/** Lê dados de um arquivo de definições (descarta itens inválidos) */
export function lerDados(lista) {
    const bloco = (d) => (BLOCOS_DADOS.some(b => b.id === d.bloco) ? d.bloco : 'dados');
    return (Array.isArray(lista) ? lista : []).filter(d => d && d.rotulo && (typeof d.valor === 'string' || d.auto === 'centroide' || d.auto === 'municipio' || (d.auto === 'area' && d.arqId)))
        .map(d => (d.auto === 'centroide' || d.auto === 'municipio' ? { auto: d.auto, rotulo: String(d.rotulo), bloco: bloco(d) }
            : d.auto === 'area' ? { auto: 'area', arqId: String(d.arqId), rotulo: String(d.rotulo), bloco: bloco(d) }
            : { rotulo: String(d.rotulo), valor: String(d.valor), bloco: bloco(d) }));
}

/* ---------- validação de CPF e CNPJ ---------- */
const soDigitos = (v) => String(v || '').replace(/\D/g, '');

/** Dígito verificador: soma dos dígitos pelos pesos, módulo 11 */
function digito(digs, pesos) {
    const soma = pesos.reduce((t, p, i) => t + p * Number(digs[i]), 0), r = soma % 11;
    return r < 2 ? 0 : 11 - r;
}

/** CPF válido (11 dígitos, não repetidos, dois dígitos verificadores corretos) */
export function cpfValido(v) {
    const d = soDigitos(v);
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    const d1 = digito(d, [10, 9, 8, 7, 6, 5, 4, 3, 2]);
    const d2 = digito(d, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
    return d1 === Number(d[9]) && d2 === Number(d[10]);
}

/** CNPJ válido (14 dígitos, não repetidos, dois dígitos verificadores corretos) */
export function cnpjValido(v) {
    const d = soDigitos(v);
    if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
    const d1 = digito(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
    const d2 = digito(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
    return d1 === Number(d[12]) && d2 === Number(d[13]);
}

export const formatarCpf = (v) => soDigitos(v).replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
export const formatarCnpj = (v) => soDigitos(v).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');

/**
 * Valida o valor conforme o dado: "CPF" e "CNPJ" exigem número válido (aceita com ou sem pontuação) e o valor
 * é guardado formatado. Outros dados não têm validação. Devolve { ok, valor } ou { ok: false, erro }.
 */
export function validarDado(rotulo, valor) {
    const r = plain(rotulo);
    if (r === 'cpf') return cpfValido(valor) ? { ok: true, valor: formatarCpf(valor) } : { ok: false, erro: 'CPF inválido. Informe 11 dígitos com os dígitos verificadores corretos.' };
    if (r === 'cpf/cnpj') {   // aceita um ou outro: 11 dígitos é CPF, 14 é CNPJ
        if (cpfValido(valor)) return { ok: true, valor: formatarCpf(valor) };
        if (cnpjValido(valor)) return { ok: true, valor: formatarCnpj(valor) };
        return { ok: false, erro: 'CPF/CNPJ inválido. Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) com os dígitos verificadores corretos.' };
    }
    if (r === 'cnpj') return cnpjValido(valor) ? { ok: true, valor: formatarCnpj(valor) } : { ok: false, erro: 'CNPJ inválido. Informe 14 dígitos com os dígitos verificadores corretos.' };
    return { ok: true, valor };
}

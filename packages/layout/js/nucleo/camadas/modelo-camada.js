import { larguraValida, tamanhoValido, corNova } from './estilo.js';
import { COR_RE, PADROES, TRANSP_PADRAO, transpValida, padraoInicial, padraoValido, tiposDeFeicoes } from '#nucleo/vector/estilo-camada.js';
import { semAcento } from '../util/texto.js';

/**
 * Modelos de camada e criação de camadas (puro, sem DOM).
 *
 * Modelo de camada = { id, nome, tipo, padrao, cor, usuario }: o que Configurações > Legenda cadastra e
 * o que o editor da camada (card 1) oferece em "Modelo da camada". `tipo` é poligono | linha | ponto; `padrao` é
 * um dos PADROES desse tipo; `cor` é '#rrggbb'. As fontes dos dados não são mais do modelo nem da camada: têm lista própria (card 9).
 *
 * Camada (item de st.arquivos) = { id, file, text, geometria (tipo das feições: poly, line ou point; #nucleo/vector/por-tipo.js), features, principal, nome, modeloId, padrao, ponto, cor, tabelaVertices }.
 * A camada principal (a primeira inserida; a ordem da lista só define a sobreposição) dá o enquadramento, a escala e o centroide do layout.
 * "Calcular área" não é guardado na camada: é o item de área da lista do card 7 (st.dados) que existir ou não.
 */
export const MAX_NOME = 60;

const plain = (s) => semAcento(String(s ?? '').replace(/[_\-.]+/g, ' '));

/** Identificador curto e único de uma camada carregada */
export const novoIdArquivo = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const limpo = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);

/** Nome do arquivo sem a extensão e com os sublinhados trocados por espaço */
export const nomeDoArquivo = (file) => limpo(String(file || '').replace(/\.[^.]+$/, '').replace(/_+/g, ' '), MAX_NOME);

/** Modelo no formato { id, nome, tipo, padrao, cor, usuario } ou null */
export function normalizarModelo(raw, usuario = false) {
    if (!raw || typeof raw !== 'object') return null;
    const nome = limpo(raw.nome ?? raw.name, MAX_NOME);
    if (!nome) return null;
    const { tipo, cor: corRaw } = raw; let { padrao } = raw;
    if (!PADROES[tipo]) return null;
    if (!padraoValido(tipo, padrao)) padrao = padraoInicial(tipo);
    const cor = COR_RE.test(corRaw || '') ? corRaw.toLowerCase() : '';
    const preenchimento = COR_RE.test(raw.preenchimento || '') ? raw.preenchimento.toLowerCase() : '';
    return { id: String(raw.id || 'o-' + plain(nome).replace(/\W+/g, '-')), nome, tipo, padrao, cor, preenchimento, transparencia: transpValida(raw.transparencia), largura: larguraValida(raw.largura) ?? '', tamanho: tamanhoValido(raw.tamanho) ?? '', usuario };
}

/** Modelos do aplicativo e, depois, os do usuário; nome repetido (sem acento e caixa) vale só o primeiro */
export function todosModelos(oficiais, usuarios) {
    const vistos = new Set(), out = [];
    [...(oficiais || []).map(m => normalizarModelo(m, false)), ...(usuarios || []).map(m => normalizarModelo(m, true))].forEach(m => {
        if (m && !vistos.has(plain(m.nome))) { vistos.add(plain(m.nome)); out.push(m); }
    });
    return out;
}

/** O modelo serve a uma camada com essas geometrias ({ poly, line, point })? */
export const compativel = (m, tipos) => (m.tipo === 'poligono' ? tipos.poly : m.tipo === 'linha' ? (tipos.poly || tipos.line) : tipos.point);

/** Modelo cujo nome é o texto (ou está contido nele); o nome mais longo ganha */
export function sugerirModelo(textos, modelos, tipos) {
    const lista = [].concat(textos).map(plain).filter(Boolean), cands = modelos.filter(m => compativel(m, tipos));
    for (const t of lista) { const m = cands.find(x => plain(x.nome) === t); if (m) return m; }
    const todos = lista.join(' | ');
    return cands.filter(m => todos.includes(plain(m.nome))).sort((a, b) => b.nome.length - a.nome.length)[0] || null;
}

/** Copia o modelo para a camada (nome, cor e o padrão do tipo dele); o modelo não tem transparência do traço nem do ponto: ficam opacos */
export function aplicarModelo(c, m) {
    c.nome = m.nome; c.modeloId = m.id; if (m.cor) c.cor = m.cor;
    c.preenchimento = m.preenchimento || ''; c.transparencia = transpValida(m.transparencia); c.transpTraco = c.transpPonto = 0; c.largura = m.largura || ''; c.tamanho = m.tamanho || '';
    if (m.tipo === 'ponto') c.ponto = m.padrao; else c.padrao = m.padrao;
    return c;
}

/** Nomes das camadas do GeoJSON ou do GPKG, distintos (no KML, o do arquivo) */
const camadasDoArquivo = (features) => [...new Set((features || []).map(f => f.layer).filter(Boolean))];

/**
 * Camada nova a partir de um arquivo lido ({ id, file, text, geometria, features }); sufixo: o tipo, no nome da camada de um arquivo com vários.
 * A principal (idx 0) já nasce com a tabela (vértices, ponto inicial ou coordenadas); um modelo cujo nome bate com o do arquivo é aplicado.
 */
export function novaCamada(base, idx, modelos, usadas = [], sufixo = '') {
    const tipos = tiposDeFeicoes(base.features), nomeArq = nomeDoArquivo(base.file);
    const c = { ...base, principal: idx === 0, nome: nomeArq.slice(0, MAX_NOME - sufixo.length) + sufixo, modeloId: '', padrao: padraoInicial(tipos.poly ? 'poligono' : 'linha'), ponto: 'circulo', cor: corNova(idx === 0, usadas), preenchimento: '', transparencia: TRANSP_PADRAO, transpTraco: 0, transpPonto: 0, largura: '', tamanho: '', legenda: true, tabelaVertices: idx === 0 };
    const m = sugerirModelo([nomeArq, ...camadasDoArquivo(base.features)], modelos, tipos);
    if (m) aplicarModelo(c, m);
    return c;
}

/** O que as definições salvas guardam de cada camada */
export const descreverCamada = (c) => ({
    id: c.id, file: c.file, text: c.text, geometria: c.geometria, principal: !!c.principal, nome: c.nome, modeloId: c.modeloId || '', padrao: c.padrao, ponto: c.ponto,
    cor: c.cor || '', preenchimento: c.preenchimento || '', transparencia: transpValida(c.transparencia), transpTraco: transpValida(c.transpTraco, 0), transpPonto: transpValida(c.transpPonto, 0), largura: larguraValida(c.largura) ?? '', tamanho: tamanhoValido(c.tamanho) ?? '', legenda: c.legenda !== false, tabelaVertices: !!c.tabelaVertices
});

/** Camada lida de um arquivo de definições */
export function restaurarCamada(a, features) {
    const tipos = tiposDeFeicoes(features), tipo = tipos.poly ? 'poligono' : 'linha';
    return {
        id: a.id, file: a.file, text: a.text, geometria: features[0].kind, features, principal: !!a.principal, nome: limpo(a.nome, MAX_NOME) || nomeDoArquivo(a.file), modeloId: String(a.modeloId || ''),
        padrao: padraoValido(tipo, a.padrao) ? a.padrao : padraoInicial(tipo), ponto: padraoValido('ponto', a.ponto) ? a.ponto : 'circulo',
        cor: COR_RE.test(a.cor || '') ? a.cor.toLowerCase() : '', preenchimento: COR_RE.test(a.preenchimento || '') ? a.preenchimento.toLowerCase() : '', transparencia: transpValida(a.transparencia), transpTraco: transpValida(a.transpTraco, 0), transpPonto: transpValida(a.transpPonto, 0), largura: larguraValida(a.largura) ?? '', tamanho: tamanhoValido(a.tamanho) ?? '', legenda: a.legenda !== false, tabelaVertices: !!a.tabelaVertices
    };
}

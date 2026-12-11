import { parseStacRoot } from '../nucleo/util/tiles.js';
import { ATIVOS_PADRAO } from '../nucleo/stac/client.js';
import { validarReceita } from '../nucleo/stac/composicoes.js';
import { parseTileTemplate } from '#nucleo/util/mapa-xyz.js';
import { bus } from '#nucleo/util/bus.js';
import { normalizarModelo } from '../nucleo/camadas/modelo-camada.js';
import { BLOCOS_DADOS } from '../nucleo/util/dados-blocos.js';
import { validateModelo } from '../nucleo/layout/model.js';
import { ordenarModelo } from '../nucleo/layout/modelo-chaves-ordem.js';
import { MODELO } from '../nucleo/tema/campos-tema.js';
import { limpar, limparLinhas, idUsuarioValido, novoIdUsuario } from '#nucleo/util/limpar.js';
import { criarSaneadores } from '#plataforma/persistencia/saneadores.js';
import { criarItensUsuario } from '#plataforma/persistencia/criar-itens-usuario.js';

/**
 * Itens do usuário do EMILayout, criados em Configurações. O mecanismo (armazenamento do navegador,
 * validação, limites, importação) é o mesmo do EMIPhoto e fica em persistencia/criar-itens-usuario.js e
 * saneadores.js; aqui entram a chave, os limites e os tipos deste aplicativo (os comuns vêm de saneadores.js).
 * Todo dado lido do armazenamento ou de arquivo importado passa por `sanitize*`; itens inválidos são descartados.
 *
 *   { version: 1,
 *     themes:    [{ id, name, css }],
 *     logos:     [{ id, name, svg }],
 *     nortes:    [{ id, name, svg }],       setas de norte (entram na galeria de setas)
 *     providers: [{ id, name, url, credit }],
 *     stacs:     [{ id, name, url, colecoes, recursos, miniatura, assinatura }],   recursos = os listados na janela de resultados ('' = todos);   miniatura = recurso de prévia (um só);
 *                assinatura = serviço de token SAS (https, com {colecao}), ou ''
 *     composicoes: [{ id, name, tipo, bandas, formula, min, max, cores }],   tipo rgb (bandas R, G, B) ou indice (fórmula, mínimo,
 *                máximo e cores da rampa); ver nucleo/stac/composicoes.js
 *     legendas:  [{ id, name, tipo, padrao, cor, preenchimento, transparencia, largura, tamanho }],   modelo de camada: nome, tipo (poligono | linha | ponto), padrão do
 *                traço ou do ponto e cor ('#rrggbb')
 *     fontes:    [{ id, name }],             fontes de dados cartográficos (sugestões do card Fontes)
 *     people:    [{ id, name }],             responsáveis
 *     roles:     [{ id, name }],             cargos (até 3 linhas)
 *     timbres:   [{ id, name, text }],       name = nome (1 linha); text = texto (até 4 linhas)
 *     modelos:   [{ id, name, modelo }]      modelo = JSON de layout resolvido (sem extends)
 *     dados:     [{ id, name, bloco, opcoes }] }  name = rótulo do dado; bloco: dados | caracterizacao | car; opcoes: "a, b"
 * Os ids começam com "u-".
 */

export const LIMITS = { items: { logos: 50, nortes: 50, providers: 50, stacs: 50, composicoes: 50, legendas: 100, fontes: 100, people: 200, roles: 100, timbres: 50, dados: 100, modelos: 30, themes: 50 }, nameLength: 60, roleLength: 120, roleLines: 3, timbreLength: 400, timbreLines: 4, timbreNameLength: 30, creditLength: 120, fieldLength: 200, svgBytes: 512 * 1024, modeloBytes: 400 * 1024 };

const clean = limpar;
const isId = idUsuarioValido;
export const cleanLines = limparLinhas;
export const newId = novoIdUsuario;

const saneadores = criarSaneadores({ limites: LIMITS, parseTileTemplate, obrigatorias: MODELO.obrigatorias });
export const cleanRole = saneadores.cleanRole;
export const cleanTimbre = saneadores.cleanTimbre;
export const cleanTimbreName = saneadores.cleanTimbreName;
export const timbreNameFromText = saneadores.timbreNameFromText;
export const sanitizeTheme = saneadores.sanitizeTheme;
export const sanitizeSvg = saneadores.sanitizeSvg;
export const sanitizeProvider = saneadores.sanitizeProvider;
export const sanitizeName = saneadores.sanitizeName;
export const sanitizeRole = saneadores.sanitizeRole;
export const sanitizeTimbre = saneadores.sanitizeTimbre;

/** Lista "a, b, c" -> "a, b, c" limpa (sem vazios, sem repetidos); aceita também array */
export function cleanList(v) {
    const parts = (Array.isArray(v) ? v : String(v == null ? '' : v).split(',')).map(clean).filter(Boolean);
    return [...new Set(parts)].join(', ').slice(0, LIMITS.fieldLength);
}

/** Serviço de token SAS: endereço https (com {colecao} no lugar da coleção) ou '' */
export function cleanAssinatura(v) {
    const t = clean(v).slice(0, LIMITS.fieldLength);
    if (!t) return '';
    try { const u = new URL(t.replace('{colecao}', 'x')); return u.protocol === 'https:' && !u.username && !u.password ? t : null; } catch { return null; }
}

/** Serviço STAC: nome (também o texto da legenda da imagem), raiz https, coleções padrão, recursos listados, recurso de prévia e serviço de token (opcionais) */
export function sanitizeStac(raw) {
    const name = raw && clean(raw.name).slice(0, LIMITS.nameLength);
    if (!raw || !isId(raw.id) || !name) return null;
    const parsed = parseStacRoot(raw.url), assinatura = cleanAssinatura(raw.assinatura);
    if (!parsed.ok || assinatura === null) return null;
    return {
        id: raw.id, name, url: parsed.url, colecoes: cleanList(raw.colecoes), recursos: cleanList(raw.recursos),
        miniatura: clean(raw.miniatura).split(/[\s,]+/)[0].slice(0, LIMITS.nameLength), assinatura
    };
}

/** Fonte no formato de itens/stac/fontes.json, a partir de um serviço do usuário */
export function stacToFonte(s) {
    return {
        id: s.id, nome: s.name + ' *', raiz: s.url, descricao: s.name,
        colecoes: s.colecoes ? s.colecoes.split(', ') : [], ativos: ATIVOS_PADRAO.slice(), ...(s.recursos ? { recursos: s.recursos.split(', ') } : {}),
        ...(s.miniatura ? { miniatura: s.miniatura } : {}), ...(s.assinatura ? { assinatura: s.assinatura } : {}),
        campos: { nuvens: 'eo:cloud_cover', cena: 's2:product_uri' }, usuario: true
    };
}

/**
 * Fonte STAC no formato de itens/stac/fontes.json a partir da versão do usuário de uma fonte do aplicativo (`o`): os campos do
 * formulário (nome, endereço, coleções, recursos, miniatura e serviço de token) por cima da do aplicativo, que mantém o id, a
 * descrição da legenda, os campos e a atribuição.
 */
export function stacSobreOficial(s, o) {
    const { recursos: _r, miniatura: _m, assinatura: _a, ...resto } = o;
    return {
        ...resto, nome: s.name, raiz: s.url, colecoes: s.colecoes ? s.colecoes.split(', ') : [],
        ...(s.recursos ? { recursos: s.recursos.split(', ') } : {}), ...(s.miniatura ? { miniatura: s.miniatura } : {}), ...(s.assinatura ? { assinatura: s.assinatura } : {}),
    };
}

/** Modelo de camada (Configurações > Legenda): nome, tipo, padrão, cor do traço, cor e transparência do preenchimento. */
export function sanitizeLegenda(raw) {
    if (!raw || !isId(raw.id)) return null;
    const m = normalizarModelo(raw, true);
    return m ? { id: raw.id, name: m.nome, tipo: m.tipo, padrao: m.padrao, cor: m.cor, preenchimento: m.preenchimento, transparencia: m.transparencia, largura: m.largura, tamanho: m.tamanho } : null;
}

/** Fonte de dados cartográficos: só o texto (1 linha) */
export function sanitizeFonte(raw) {
    const name = raw && clean(raw.name).slice(0, LIMITS.fieldLength);
    return raw && isId(raw.id) && name ? { id: raw.id, name } : null;
}

/** Tipo de dado: rótulo, bloco do layout e opções de valor (opcionais) */
export function sanitizeDado(raw) {
    const name = raw && clean(raw.name).slice(0, LIMITS.nameLength);
    if (!raw || !isId(raw.id) || !name) return null;
    return { id: raw.id, name, bloco: BLOCOS_DADOS.some(b => b.id === raw.bloco) ? raw.bloco : 'dados', opcoes: cleanList(raw.opcoes) };
}
/** Composição do usuário: receita de nucleo/stac/composicoes.js com `name` (o nome) e o id do usuário */
export function sanitizeComposicao(raw) {
    if (!raw || !isId(raw.id)) return null;
    const v = validarReceita({ ...raw, nome: clean(raw.name) });
    if (!v.ok) return null;
    const { nome, ...r } = v.receita;
    return { ...r, id: raw.id, name: nome };
}

/**
 * Receita no formato de itens/stac/composicoes.json, a partir de uma composição do usuário. A versão do usuário de uma
 * composição do aplicativo (`substitui`) fica com o id da do aplicativo, para valer no lugar dela.
 */
export const composicaoParaReceita = ({ name, substitui, base, ...r }) => ({ ...r, id: substitui || r.id, nome: name });

/** Modelo de layout do usuário: { id, name, modelo }; `modelo` é o JSON já resolvido (sem `extends`) e válido */
export function sanitizeModelo(raw) {
    const name = raw && clean(raw.name).slice(0, LIMITS.nameLength);
    if (!raw || !isId(raw.id) || !name || !raw.modelo || typeof raw.modelo !== 'object' || Array.isArray(raw.modelo)) return null;
    let modelo;
    try { const txt = JSON.stringify(raw.modelo); if (txt.length > LIMITS.modeloBytes) return null; modelo = ordenarModelo(JSON.parse(txt)); } catch { return null; }
    delete modelo.extends; delete modelo.abstrato;
    modelo.id = raw.id; modelo.nome = name;
    return validateModelo(modelo).length ? null : { id: raw.id, name, modelo };
}


const itens = criarItensUsuario({
    chave: 'emilayout.userCatalog', app: 'EMILayout', limites: LIMITS,
    tipos: { themes: sanitizeTheme, logos: sanitizeSvg, nortes: sanitizeSvg, providers: sanitizeProvider, stacs: sanitizeStac, composicoes: sanitizeComposicao, legendas: sanitizeLegenda, fontes: sanitizeFonte, people: sanitizeName, roles: sanitizeRole, timbres: sanitizeTimbre, dados: sanitizeDado, modelos: sanitizeModelo },
    nomeUnico: ['composicoes', 'legendas', 'fontes', 'people', 'roles', 'timbres', 'dados', 'modelos'],
    aoMudar: () => bus.emit('user-catalog-change'),
});

export const KINDS = itens.KINDS;
export const sanitizeCatalog = itens.sanitizeCatalog;
export const isPersistent = itens.isPersistent;
export const userCatalog = itens.userCatalog;
export const loadUserCatalog = itens.loadUserCatalog;
export const addItem = itens.addItem;
export const updateItem = itens.updateItem;
export const removeItem = itens.removeItem;
export const mergeItems = itens.mergeItems;
export const exportCatalog = itens.exportCatalog;
export const importCatalog = itens.importCatalog;

export const findUserLogo = (id) => userCatalog().logos.find(l => l.id === id) || null;

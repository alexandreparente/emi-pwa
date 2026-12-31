import { COR_RE, estiloResolvido, padraoInicial, padraoValido, simboloSvg } from '#nucleo/vector/estilo-camada.js';
import { juntarPartes, paraGeometria, tipoDaGeometria } from './geo/feicoes.js';

/**
 * Camadas do EMIMap (regras, sem tela). Camada = { id, nome, tipo, origem, visivel, cor, feicoes }:
 *   tipo     'poligono' | 'linha' | 'ponto' (criada no app: MultiPolygon, MultiLineString ou MultiPoint na exportação)
 *            ou 'misto' (só a de consulta, de um FlatGeobuf que não declara um tipo único; os outros arquivos abrem uma camada por tipo)
 *   origem   'criada' (Criar camada, Centroides) ou 'arquivo' (KML, KMZ, GeoJSON, GPKG, FlatGeobuf)
 *   semArquivo  true: criada ou mudada no app e ainda não salva em arquivo (faltaSalvar)
 *   recebe   'Rotas' ou 'Coordenadas': a camada que o aplicativo criou no Criar camada da pesquisa e em que põe as próximas;
 *            recebeuEm (ms): a última vez, que decide a camada padrão (camadasQueRecebem)
 *   consulta (só a camada de consulta, FlatGeobuf: apenas consulta, não se edita) { arquivo (persistencia/arquivos.js),
 *            def (definição proj4 do sistema do arquivo; null = WGS 84), leitura (leituraDasColunas), total, limites
 *            [oeste, sul, leste, norte] }; as feições dela são só as da área visível (camadas/consulta.js), não se guardam
 *   feicoes  GeoJSON Feature (Polygon, LineString, Point ou, com duas ou mais partes, MultiPolygon e MultiLineString: a
 *            união de feições separadas e as feições múltiplas dos arquivos), properties { nome, observacao, ...colunas }
 *   campos   colunas criadas na tabela de atributos: [{ nome, tipo: 'texto' | 'numero' }] (valor '' quando vazio)
 *   rotulos, medidas  rótulos e rótulos das medidas ligados na camada (botões Rótulos e Rotular medidas), guardados com ela
 *   rotulo   coluna mostrada nos rótulos (Propriedades > Rótulo); sem ela, ou se a coluna saiu, a primeira (Nome): colunaRotulo
 *   estilo   padrao (do traço) e ponto (o símbolo), pelos padrões comuns aos três apps (#nucleo/vector/estilo-camada.js); cor do traço, preenchimento (cor; vazio =
 *            a do traço), espessura (px), transparencia (da área, %: 0 = opaco, 100 = vazio), transpTraco, transpPonto (do traço e de dentro do ponto, %), raio (px)
 * Funções puras.
 */
export const TIPOS = { poligono: 'Polygon', linha: 'LineString', ponto: 'Point' };
export const ROTULO_TIPO = { poligono: 'Polígono', linha: 'Linha', ponto: 'Ponto', misto: 'Misto', imagem: 'Imagem' };
const MULTI = { poligono: 'MultiPolygon', linha: 'MultiLineString', ponto: 'MultiPoint' };
/** Cores das camadas, em rodízio (contrastam com o mapa base; o laranja fica para a camada em edição) */
export const CORES = ['#ffd400', '#00b4d8', '#e040fb', '#76ff03', '#ff5252', '#ffffff'];
/** Cor da trilha do GPS (no mapa e na marca da lista) */
export const COR_TRILHA = '#c800c8';

/** A camada aceita a geometria (tipo GeoJSON, simples ou múltipla)? A mista aceita as três */
export function aceita(tipo, geometria) {
    const t = tipoDaGeometria(geometria);
    return !!t && (tipo === 'misto' || tipo === t);
}

/** Tipo de uma lista de feições GeoJSON: o único presente ou 'misto' (lista vazia: 'misto') */
export function tipoDasFeicoes(feicoes) {
    const tipos = new Set(feicoes.map(f => tipoDaGeometria(f.geometry.type)));
    return tipos.size === 1 ? [...tipos][0] : 'misto';
}

/** Camada mista guardada antes de os arquivos abrirem uma camada por tipo → uma de cada tipo, na ordem da lista (pontos por cima);
 *  a primeira fica com o id. As outras camadas (e a mista de consulta, lida por partes) voltam como estão */
export function separarMista(c) {
    if (c.tipo !== 'misto' || c.consulta) return [c];
    const partes = [['ponto', 'pontos'], ['linha', 'linhas'], ['poligono', 'polígonos']].map(([tipo, rotulo]) => ({ tipo, rotulo, feicoes: c.feicoes.filter(f => tipoDaGeometria(f.geometry.type) === tipo) })).filter(p => p.feicoes.length);
    if (!partes.length) return [{ ...c, tipo: 'poligono' }];
    return partes.map(({ tipo, rotulo, feicoes }, i) => ({ ...c, id: i ? `${c.id}-${tipo}` : c.id, nome: partes.length > 1 ? `${c.nome} (${rotulo})` : c.nome, tipo, feicoes }));
}

/** Nome livre entre os das camadas: "Nome", "Nome (2)", "Nome (3)"... */
export function nomeUnico(nome, camadas) {
    const base = String(nome || '').trim() || 'Camada';
    const usados = new Set(camadas.map(c => c.nome));
    if (!usados.has(base)) return base;
    let i = 2;
    while (usados.has(`${base} (${i})`)) i++;
    return `${base} (${i})`;
}


/** Colunas fixas da tabela de atributos (toda feição tem) e nomes que uma coluna nova não pode usar (os da exportação e os internos) */
export const COLUNAS_FIXAS = [{ nome: 'nome', rotulo: 'Nome', tipo: 'texto' }, { nome: 'observacao', rotulo: 'Observação', tipo: 'texto' }];
const RESERVADOS = ['nome', 'observacao', 'area_ha', 'area_m2', 'perimetro_m', 'comprimento_m', 'id', 'mode', 'selected', 'alvo', 'apagada', 'coordinatePointIds'];
export const TIPOS_COLUNA = { texto: 'Texto', numero: 'Número' };
const NOME_COLUNA = /^[a-z][a-z0-9_]{0,29}$/;

/** Medidas que a exportação grava (calculadas da geometria): ao carregar o arquivo de volta, não viram colunas */
const MEDIDAS_EXPORTADAS = ['area_ha', 'area_m2', 'perimetro_m', 'comprimento_m'];

/** Nome de coluna para um atributo do arquivo: sem acento, minúsculas, o que não é letra, número ou "_" vira "_", começando
 * por letra (senão, "c_" antes), até 30; se for reservado ou já usado, ganha "_2", "_3"... */
function colunaDoArquivo(chave, usados) {
    let base = String(chave).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
    if (!/^[a-z]/.test(base)) base = 'c_' + base;
    base = base.slice(0, 30).replace(/_+$/, '');
    let nome = base, i = 2;
    while (RESERVADOS.includes(nome) || usados.has(nome)) { const suf = '_' + i++; nome = base.slice(0, 30 - suf.length) + suf; }
    usados.add(nome);
    return nome;
}

/**
 * Feições dos leitores (nucleo/vector/readers.js, com os atributos do arquivo em `attrs`) → { feicoes, campos } da camada.
 * Os atributos viram colunas da tabela: número quando todos os valores preenchidos são números, senão texto; vazio = ''.
 * O atributo "observacao" (ou "Observação") vai para a coluna fixa Observação; as medidas que o próprio app exporta (area_ha,
 * area_m2, perimetro_m, comprimento_m) ficam de fora, porque são calculadas da geometria. O Nome (o rótulo no mapa) é o nome da feição
 * no arquivo (name, nome ou Name; o <name> do KML); se nenhuma feição tem nome, é o valor da primeira coluna de texto
 * preenchida; sem coluna de texto, fica vazio.
 * Um MultiPolygon ou MultiLineString do arquivo (ou um Placemark do KML com vários polígonos ou várias linhas), que os
 * leitores entregam em partes seguidas com os mesmos atributos (o mesmo objeto `attrs`), volta a ser uma feição só; o
 * multiponto continua um ponto por feição.
 */
export function camadaDaLeitura(lidas) {
    const chaves = [], tipos = new Map();
    lidas.forEach(f => Object.entries(f.attrs || {}).forEach(([k, v]) => {
        if (MEDIDAS_EXPORTADAS.includes(k)) return;
        if (!tipos.has(k)) { chaves.push(k); tipos.set(k, null); }
        if (v === null || v === undefined || v === '') return;
        const t = typeof v === 'number' && Number.isFinite(v) ? 'numero' : 'texto';
        tipos.set(k, tipos.get(k) === 'texto' || t === 'texto' ? 'texto' : 'numero');
    }));
    const ehObs = (k) => String(k).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === 'observacao';
    const chaveObs = chaves.find(ehObs);
    const usados = new Set(), campos = [], coluna = new Map();
    chaves.filter(k => k !== chaveObs).forEach(k => {
        const nome = colunaDoArquivo(k, usados), tipo = tipos.get(k) || 'texto';
        coluna.set(k, nome);
        campos.push({ nome, tipo });
    });
    const texto = (v) => (v === null || v === undefined ? '' : String(v).trim());
    const chaveNome = lidas.some(f => f.name) ? null
        : chaves.find(k => k !== chaveObs && tipos.get(k) === 'texto' && lidas.some(f => texto((f.attrs || {})[k])));
    const feicoes = lidas.map(f => {
        const a = f.attrs || {}, props = { nome: f.name || (chaveNome ? texto(a[chaveNome]) : ''), observacao: chaveObs ? texto(a[chaveObs]) : '' };
        coluna.forEach((nome, k) => {
            const v = a[k];
            props[nome] = v === null || v === undefined || v === '' ? '' : tipos.get(k) === 'numero' ? v : String(v);
        });
        return { type: 'Feature', properties: props, geometry: paraGeometria(f) };
    });
    return { feicoes: juntarMultiplas(lidas, feicoes), campos };
}

/**
 * Colunas de um arquivo cujo cabeçalho diz as colunas e o tipo de cada uma (FlatGeobuf: lido por partes, sem ver todas as
 * feições) → como os atributos de cada feição vão para as colunas da tabela, pelas regras de camadaDaLeitura: Observação
 * para a coluna fixa, as medidas exportadas de fora; o Nome é a coluna name ou nome (sem diferenciar maiúsculas) ou, sem
 * ela, a primeira coluna de texto.
 *   leituraDasColunas([{ nome, numero }]) → { campos, mapa: [[chave, coluna, tipo]], chaveNome, chaveObs }
 *   propriedadesDaLeitura(leitura, atributos) → properties da feição na camada
 */
export function leituraDasColunas(colunas) {
    const sem = (k) => String(k).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const cols = colunas.filter(c => !MEDIDAS_EXPORTADAS.includes(c.nome));
    const chaveObs = (cols.find(c => sem(c.nome) === 'observacao') || {}).nome || null;
    const usados = new Set(), campos = [], mapa = [];
    cols.filter(c => c.nome !== chaveObs).forEach(c => {
        const nome = colunaDoArquivo(c.nome, usados), tipo = c.numero ? 'numero' : 'texto';
        mapa.push([c.nome, nome, tipo]);
        campos.push({ nome, tipo });
    });
    const chaveNome = (cols.find(c => ['name', 'nome'].includes(sem(c.nome))) || cols.find(c => !c.numero && c.nome !== chaveObs) || {}).nome || null;
    return { campos, mapa, chaveNome, chaveObs };
}

export function propriedadesDaLeitura(leitura, atributos) {
    const a = atributos || {}, texto = (v) => (v === null || v === undefined ? '' : String(v).trim());
    const props = { nome: leitura.chaveNome ? texto(a[leitura.chaveNome]) : '', observacao: leitura.chaveObs ? texto(a[leitura.chaveObs]) : '' };
    leitura.mapa.forEach(([k, nome, tipo]) => {
        const v = a[k];
        props[nome] = v === null || v === undefined || v === '' ? '' : tipo === 'numero' ? Number(v) : String(v);
    });
    return props;
}

/** Junta as partes seguidas de uma mesma feição múltipla do arquivo (mesmo `attrs` e o mesmo tipo, polígono ou linha) */
function juntarMultiplas(lidas, feicoes) {
    const saida = [];
    let grupo = [];
    const fechar = () => { if (grupo.length) saida.push({ ...feicoes[grupo[0]], geometry: juntarPartes(grupo.map(i => feicoes[i].geometry)) }); grupo = []; };
    lidas.forEach((f, i) => {
        const ant = grupo.length ? lidas[grupo[grupo.length - 1]] : null;
        const junta = ant && f.kind !== 'point' && f.kind === ant.kind && f.attrs && f.attrs === ant.attrs && f.name === ant.name;
        if (!junta) fechar();
        grupo.push(i);
    });
    fechar();
    return saida;
}

/** Colunas da tabela de atributos da camada: as fixas e as criadas ({ nome, rotulo, tipo }) */
export const colunasDe = (c) => [...COLUNAS_FIXAS, ...(c.campos || []).map(x => ({ nome: x.nome, rotulo: x.nome, tipo: x.tipo }))];

/** Coluna dos rótulos da camada: a escolhida, se ainda existe; senão a primeira (Nome) */
export function colunaRotulo(c) {
    const cols = colunasDe(c);
    return cols.some(x => x.nome === c.rotulo) ? c.rotulo : cols[0].nome;
}

/** Texto do rótulo de uma feição na coluna dada ('' quando vazio) */
export function textoRotulo(f, coluna) {
    const v = f.properties ? f.properties[coluna] : undefined;
    return v === undefined || v === null ? '' : String(v).trim();
}

/** Nome de coluna nova a partir do texto digitado: sem acento, minúsculas, espaço vira "_"; erro se vazio, inválido ou repetido */
export function nomeColuna(texto, camada) {
    const nome = String(texto || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s-]+/g, '_');
    if (!nome) throw new Error('Dê um nome à coluna.');
    if (!NOME_COLUNA.test(nome)) throw new Error('Use letras, números e "_" (até 30), começando por letra.');
    if (RESERVADOS.includes(nome) || (camada.campos || []).some(x => x.nome === nome)) throw new Error(`A coluna "${nome}" já existe.`);
    return nome;
}

/** Valor digitado numa célula, conforme o tipo da coluna: texto aparado, ou número (vírgula ou ponto; vazio = ''); erro se não for número */
export function valorColuna(tipo, texto) {
    const t = String(texto ?? '').trim();
    if (tipo !== 'numero' || t === '') return t;
    const n = Number(t.replace(/\./g, (m, i) => (t.includes(',') ? '' : m)).replace(',', '.'));
    if (!Number.isFinite(n)) throw new Error(`"${t}" não é um número.`);
    return n;
}

/** Colunas criadas, saneadas (nome válido, tipo conhecido, sem repetir) */
export function sanearCampos(lista) {
    const vistos = new Set();
    return (Array.isArray(lista) ? lista : []).filter(x => x && NOME_COLUNA.test(x.nome) && !RESERVADOS.includes(x.nome) && TIPOS_COLUNA[x.tipo] && !vistos.has(x.nome) && vistos.add(x.nome))
        .map(x => ({ nome: x.nome, tipo: x.tipo }));
}

/** Propriedades da feição na camada: nome, observação e as colunas, sem as marcas do desenho (mode, selected, alvo, apagada, coordinatePointIds) */
export function propriedadesDe(f) {
    const { mode, selected, alvo, apagada, inerte, coordinatePointIds, nome, observacao, ...p } = (f && f.properties) || {};
    return { nome: nome || '', observacao: observacao || '', ...p };
}

/** Geometria da exportação: na camada de um tipo só, a forma múltipla (um Polygon vira MultiPolygon de uma parte) */
export function geometriaExportada(tipo, g) {
    if (!MULTI[tipo] || g.type.startsWith('Multi')) return g;
    return { type: MULTI[tipo], coordinates: [g.coordinates] };
}

/** Camada da trilha (para exportar em GeoJSON e KML): uma linha por trecho, na mesma feição */
export function camadaDaTrilha(trechos) {
    const partes = trechos.filter(t => t.length >= 2);
    return { nome: 'Trilha do GPS', tipo: 'linha', feicoes: partes.length ? [{ type: 'Feature', properties: { nome: 'Trilha', observacao: '' },
        geometry: { type: 'MultiLineString', coordinates: partes.map(t => t.map(p => [p.lon, p.lat])) } }] : [] };
}

/** Estilo de camada: padrões e limites (px e %) */
const ESTILO_PADRAO = { espessura: 2, transparencia: 85, transpTraco: 0, transpPonto: 15, raio: 5 };
export const LIMITES_ESTILO = { espessura: [0.5, 10], transparencia: [0, 100], raio: [2, 15] };
const limitar = (v, [min, max], padrao) => (Number.isFinite(Number(v)) && String(v).trim() !== '' ? Math.min(max, Math.max(min, Number(v))) : padrao);
/** Os padrões de traço de uma camada: os de linha ou os de polígono (também na mista) */
const tipoDoTraco = (tipo) => (tipo === 'linha' ? 'linha' : 'poligono');

/** Padrão do traço de uma camada guardada antes dos padrões comuns, que tinha só `traco` ('continuo' | 'tracejado' | 'pontilhado') */
export function padraoDoTraco(tipo, traco) {
    const linha = tipoDoTraco(tipo) === 'linha';
    if (traco === 'tracejado' || traco === 'pontilhado') return linha ? traco : 'poligono-' + traco;
    return padraoInicial(tipoDoTraco(tipo));
}

/** Estilo saneado da camada (os campos que faltam ou estão fora dos limites voltam ao padrão) */
export function estiloDe(c) {
    const cor = (v, padrao) => (COR_RE.test(v || '') ? v.toLowerCase() : padrao), traco = tipoDoTraco(c.tipo);
    return {
        padrao: padraoValido(traco, c.padrao) ? c.padrao : padraoInicial(traco),
        ponto: padraoValido('ponto', c.ponto) ? c.ponto : 'circulo',
        cor: cor(c.cor, CORES[0]), preenchimento: cor(c.preenchimento, ''),
        espessura: limitar(c.espessura, LIMITES_ESTILO.espessura, ESTILO_PADRAO.espessura),
        transparencia: limitar(c.transparencia, LIMITES_ESTILO.transparencia, ESTILO_PADRAO.transparencia),
        transpTraco: limitar(c.transpTraco, LIMITES_ESTILO.transparencia, ESTILO_PADRAO.transpTraco),
        transpPonto: limitar(c.transpPonto, LIMITES_ESTILO.transparencia, ESTILO_PADRAO.transpPonto),
        raio: limitar(c.raio, LIMITES_ESTILO.raio, ESTILO_PADRAO.raio),
    };
}

/** O estilo da camada para o mapa (mapa/mapa-ol.js), em px (o tracejado acompanha a espessura) */
export function opcoesDoEstilo(c) {
    const e = estiloDe(c), w = e.espessura, r = estiloResolvido({ ...e, largura: w });
    return { color: e.cor, weight: w, dashArray: r.dash ? r.dash.map(v => v * w).join(' ') : null, lineCap: r.cap, fillColor: e.preenchimento || e.cor,
        fillOpacity: r.preenche ? (100 - e.transparencia) / 100 : 0, radius: e.raio, ponto: e.ponto, opacity: r.opacTraco, opacidadePonto: r.opacPonto };
}

/** Pixels por unidade do símbolo SVG (1 unidade = 1 mm; 96 px por polegada) */
const PX_POR_MM = 96 / 25.4;
/** Estilo resolvido para o símbolo da lista e da prévia; tipo: 'poligono' | 'linha' | 'ponto' (na camada mista, um de cada) */
export function estiloDoSimbolo(c) {
    const e = estiloDe(c), mm = e.espessura / PX_POR_MM;
    return estiloResolvido({ ...e, largura: mm, larguraPonto: mm, tamanho: e.raio / PX_POR_MM });
}
/** Desenho da feição na lista de camadas; a mista aparece como polígono */
export const simboloDaCamada = (c) => simboloSvg(estiloDoSimbolo(c), c.tipo === 'misto' ? 'poligono' : c.tipo, { largura: '22px', altura: '11px' });

/** A camada tem o que se perde ao excluí-la: criada ou mudada (feições, atributos, colunas) e não salva em arquivo depois disso.
 *  A vazia e as que não se editam (imagem e consulta) não têm */
/** Camadas que o aplicativo criou para `recebe` ('Rotas' ou 'Coordenadas'), menos a que está em edição; a que recebeu por último, a padrão, primeiro */
export const camadasQueRecebem = (camadas, recebe, editando = null) => camadas.filter(c => c.recebe === recebe && c.id !== editando)
    .sort((a, b) => (b.recebeuEm || 0) - (a.recebeuEm || 0));

export const faltaSalvar = (c) => !!c.semArquivo && c.tipo !== 'imagem' && !c.consulta && c.feicoes.length > 0;

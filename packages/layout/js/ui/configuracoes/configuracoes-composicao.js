import { userCatalog, stacToFonte, sanitizeStac, cleanAssinatura, composicaoParaReceita, stacSobreOficial } from '../../persistencia/itens-usuario.js';
import { entradasEfetivas, mesclarOficiais, proprios } from '#nucleo/util/substituicoes.js';
import { testarServidor } from '../../nucleo/stac/teste.js';
import { validarReceita, resumoReceita, permiteDiferenca, nomeDiferenca, rampaDasCores, rampaPadrao } from '../../nucleo/stac/composicoes.js';
import { esc } from '../../nucleo/util/texto.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { parseStacRoot } from '../../nucleo/util/tiles.js';
import { COR_PRINCIPAL, LARGURA_PRINCIPAL, larguraValida, tamanhoValido, TAMANHO_PONTO, LARGURA_PONTO, corNova, estiloDe } from '../../nucleo/camadas/estilo.js';
import { PADROES, TIPOS_GEOM, TRANSP_PADRAO, transpValida, preenche, simboloSvg } from '#nucleo/vector/estilo-camada.js';
import { opcoesPadrao } from '../../camadas/padrao-geometria-seletor.js';
import { normalizarModelo } from '../../nucleo/camadas/modelo-camada.js';
import { XYZ_OFICIAIS, XYZ_PADRAO } from '../../catalogos/provedores.js';
import { NORTES, listaNortes, norteUrl } from '../../catalogos/nortes.js';
import { refreshSelect, initSelects } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { baixarArquivo } from '#interface/componentes/dom.js';
import { iconeEl } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { $, editingId, editingItem, finish, message, oficialAberto, persist, readChosen } from '#modulos/ui/configuracoes/base.js';
import { fixosEditaveis, renderList, svgDe } from '#modulos/ui/configuracoes/configuracoes-lista.js';
import { arranjar } from '../../persistencia/padroes.js';
import { criarFormularioSvg } from '#modulos/ui/configuracoes/form-svg.js';
import { initUserSettings as iniciarJanelaComum } from '#modulos/ui/configuracoes/configuracoes-janela.js';

/**
 * Configurações do EMILayout: a janela, as abas comuns e o que é comum aos dois aplicativos vêm de js/ui/configuracoes/ (compartilhado);
 * aqui ficam só as abas que o EMILayout tem a mais: serviços STAC, composições de bandas, setas de norte, modelos de camada (legendas), fontes, dados e modelos de layout.
 * Cada uma tem o formulário (adicionar, atualizar, importar, exportar), a lista e a ligação com o aplicativo.
 */

/** Itens oficiais (itens/) e ações do aplicativo, entregues por initUserSettings */
const hooks = {
    modelos: { oficiais: () => [], oficial: () => null, abrirEditor: () => {}, novo: () => {}, importar: async () => { throw new Error('indisponível'); } },
    stacs: () => [], composicoes: () => [], rampas: () => [], legendas: () => [], fontes: () => [], dados: () => [], fontesPadrao: () => [],
};

// ---------------------------------------------------------------- STAC
const STAC_FIELDS = ['name', 'url', 'colecoes', 'recursos', 'miniatura', 'assinatura'];
const lerStac = () => Object.fromEntries(STAC_FIELDS.map(f => [f, $('settings-stac-' + f).value]));

function fillStac(s) { STAC_FIELDS.forEach(f => { $('settings-stac-' + f).value = s[f] || ''; }); }

/** Fonte STAC do aplicativo (itens/stac/fontes.json) no formato do formulário, para editar a versão do usuário */
const stacParaFormulario = (f) => ({ name: f.nome, url: f.raiz, colecoes: (f.colecoes || []).join(', '), recursos: (f.recursos || []).join(', '), miniatura: f.miniatura || '', assinatura: f.assinatura || '' });

function clearStac() { STAC_FIELDS.forEach(f => { $('settings-stac-' + f).value = ''; }); }

/** Confere o formulário; devolve o endereço lido (parseStacRoot) ou null, já com a mensagem de erro */
function validarStac(nomeObrigatorio) {
    const name = $('settings-stac-name').value.trim();
    const parsed = parseStacRoot($('settings-stac-url').value);
    if (nomeObrigatorio && !name) { message('settings-stac-msg', 'Informe um nome para o serviço STAC.', true); $('settings-stac-name').focus(); return null; }
    if (!parsed.ok) { message('settings-stac-msg', parsed.error, true); return null; }
    if (cleanAssinatura($('settings-stac-assinatura').value) === null) { message('settings-stac-msg', 'O serviço de token deve ser um endereço https://.', true); $('settings-stac-assinatura').focus(); return null; }
    return parsed;
}

async function addStac() {
    const parsed = validarStac(true);
    if (!parsed) return;
    const name = $('settings-stac-name').value.trim(), current = editingItem('stacs'), editando = current || oficialAberto('stacs');
    try {
        await persist('stacs', current, { ...lerStac(), name, url: parsed.url });
        if (editando) finish('stacs', current); else clearStac();
        const done = editando ? 'atualizado' : 'adicionado';
        message('settings-stac-msg', 'Serviço "' + name + '" ' + done + '. Ele já está em 4. Imagens (STAC) > Catálogo, marcado com *.');
    } catch (err) { message('settings-stac-msg', 'Não foi possível ' + (current ? 'atualizar' : 'adicionar') + ': ' + err.message, true); }
}

/** Testar (servidor STAC): percorre busca e leitura (nucleo/stac/teste.js), mostra cada etapa e preenche o que o teste descobriu */
async function testStac() {
    const parsed = validarStac(false);
    if (!parsed) return;
    const botao = $('settings-stac-test'), msg = $('settings-stac-msg');
    botao.disabled = true; message('settings-stac-msg', 'Testando ' + parsed.host + '…', 'info');
    try {
        const s = sanitizeStac({ ...lerStac(), id: 'u-teste', name: 'teste', url: parsed.url });
        const r = await testarServidor(stacToFonte(s));
        if (r.sugestao.colecoes && !$('settings-stac-colecoes').value.trim()) $('settings-stac-colecoes').value = r.sugestao.colecoes;
        if (r.sugestao.assinatura) $('settings-stac-assinatura').value = r.sugestao.assinatura;
        // cada etapa com o ícone do resultado (SVG, não caractere): circle-check, triangle-exclamation ou xmark
        const etapa = (e) => { const i = iconeEl(e.ok ? 'circle-check' : e.aviso ? 'triangle-exclamation' : 'xmark'); i.classList.add('teste-etapa-' + (e.ok ? 'ok' : e.aviso ? 'aviso' : 'erro')); return [i, ' ' + e.texto]; };
        // o resumo, no fim, no feedback do DS (verde ou vermelho); as etapas acima, em texto com o ícone de cada uma
        const resumo = document.createElement('span');
        definirFeedback(resumo, r.ok ? 'O servidor funciona com o EMILayout.' : 'O servidor ainda não funciona com o EMILayout: veja a etapa marcada em vermelho.', r.ok ? 'sucesso' : 'erro');
        const linhas = [...r.etapas.map(etapa), [resumo]];
        msg.classList.remove('feedback', 'info', 'success', 'warning', 'danger'); msg.classList.add('report-info'); msg.hidden = false;
        msg.replaceChildren(...linhas.flatMap((l, i) => i ? [document.createElement('br'), ...l] : l));
    } catch (err) { message('settings-stac-msg', 'Não foi possível testar: ' + (err.message || err), true); }
    botao.disabled = false;
}

// ---------------------------------------------------------------- composições (bandas STAC)
const tipoComposicao = () => $('settings-composicao-tipo').value || 'rgb';
const RGB = ['r', 'g', 'b'];

/** Rampas do catálogo (itens/stac/composicoes.json) nos dois selects, cada opção com a faixa de cores (data-rampa) */
function preencherRampas() {
    const opcoes = hooks.rampas().map(r => `<option value="${esc(r.id)}" data-rampa="${esc(r.cores.join(','))}">${esc(r.nome)}</option>`).join('');
    ['rampa', 'dif-rampa'].forEach(k => { $('settings-composicao-' + k).innerHTML = opcoes; });
}

/** Escolhe no select a rampa com estas cores; sem elas (ou fora do catálogo), a padrão do uso ('sequencial' ou 'divergente') */
function escolherRampa(k, cores, tipo) {
    const r = (cores && rampaDasCores(hooks.rampas(), cores)) || rampaPadrao(hooks.rampas(), tipo);
    $('settings-composicao-' + k).value = r ? r.id : ''; refreshSelect($('settings-composicao-' + k));
}

/** Cores da rampa escolhida no select */
const coresDaRampa = (k) => (hooks.rampas().find(r => r.id === $('settings-composicao-' + k).value) || {}).cores || [];

/** Mostra os campos do tipo escolhido: as três bandas (RGB) ou fórmula e rampa com mínimo e máximo (índice); com a diferença marcada, a rampa e a faixa dela */
function mostrarTipoComposicao() {
    const indice = tipoComposicao() === 'indice', dif = indice && $('settings-composicao-dif').checked;
    $('settings-composicao-rgb').hidden = indice;
    ['formula-campo', 'faixa', 'dif-campo'].forEach(k => { $('settings-composicao-' + k).hidden = !indice; });
    ['dif-faixa'].forEach(k => { $('settings-composicao-' + k).hidden = !dif; });
}

function fillComposicao(c) {
    $('settings-composicao-name').value = c.name;
    $('settings-composicao-tipo').value = c.tipo; refreshSelect($('settings-composicao-tipo'));
    RGB.forEach((k, i) => { $('settings-composicao-' + k).value = c.tipo === 'rgb' ? c.bandas[i] : ''; });
    $('settings-composicao-formula').value = c.formula || '';
    $('settings-composicao-min').value = c.tipo === 'indice' ? c.min : -1;
    $('settings-composicao-max').value = c.tipo === 'indice' ? c.max : 1;
    escolherRampa('rampa', c.cores, 'sequencial');
    $('settings-composicao-dif').checked = !!c.diferenca;
    $('settings-composicao-dif-min').value = c.diferenca ? c.diferenca.min : -1;
    $('settings-composicao-dif-max').value = c.diferenca ? c.diferenca.max : 1;
    escolherRampa('dif-rampa', c.diferenca && c.diferenca.cores, 'divergente');
    mostrarTipoComposicao();
    $('settings-composicao-name').focus();
}

function clearComposicao() {
    ['name', 'r', 'g', 'b', 'formula'].forEach(k => { $('settings-composicao-' + k).value = ''; });
    $('settings-composicao-min').value = -1; $('settings-composicao-max').value = 1;
    $('settings-composicao-dif-min').value = -1; $('settings-composicao-dif-max').value = 1;
    $('settings-composicao-dif').checked = false;
    escolherRampa('rampa', null, 'sequencial'); escolherRampa('dif-rampa', null, 'divergente');
    $('settings-composicao-tipo').value = 'rgb'; refreshSelect($('settings-composicao-tipo'));
    mostrarTipoComposicao();
}

async function addComposicao() {
    const tipo = tipoComposicao(), name = $('settings-composicao-name').value.replace(/\s+/g, ' ').trim();
    const dados = tipo === 'rgb'
        ? { tipo, bandas: RGB.map(k => $('settings-composicao-' + k).value.trim()) }
        : { tipo, formula: $('settings-composicao-formula').value, min: $('settings-composicao-min').value, max: $('settings-composicao-max').value, cores: coresDaRampa('rampa'),
            ...($('settings-composicao-dif').checked ? { diferenca: { min: $('settings-composicao-dif-min').value, max: $('settings-composicao-dif-max').value, cores: coresDaRampa('dif-rampa') } } : {}) };
    const v = validarReceita({ ...dados, nome: name });
    if (!v.ok) { message('settings-composicao-msg', v.erro, true); return; }
    // em edição: uma composição sua, a sua versão de uma do aplicativo (`substitui`) ou uma do aplicativo ainda sem versão sua
    const current = editingItem('composicoes'), oficial = oficialAberto('composicoes');
    const alvo = (current && current.substitui) || (oficial && oficial.id);
    if ((!current || current.name.toLowerCase() !== name.toLowerCase()) && hooks.composicoes().some(r => r.id !== alvo && r.nome.toLowerCase() === name.toLowerCase())) { message('settings-composicao-msg', '"' + name + '" já vem cadastrada no aplicativo.', true); return; }
    const { id: _id, nome: _nome, ...receita } = v.receita;
    try {
        await persist('composicoes', current, { ...receita, name });
        if (current || oficial) { finish('composicoes', current); message('settings-composicao-msg', 'Composição "' + name + '" atualizada' + (alvo ? ': a sua versão vale no lugar da do aplicativo (Restaurar padrão do aplicativo a desfaz).' : '.')); }
        else { clearComposicao(); message('settings-composicao-msg', 'Composição "' + name + '" adicionada. Ela aparece em 4. Imagens > Imagens encontradas nas cenas que têm as bandas.'); }
    } catch (err) { message('settings-composicao-msg', 'Não foi possível ' + (current ? 'atualizar' : 'adicionar') + ': ' + err.message, true); }
}

/** Amostra da composição na lista: a rampa do índice ou as três letras das bandas */
const rotuloComposicao = (nome, r) => nome + ' — ' + resumoReceita(r) + (permiteDiferenca(r) ? ' · forma ' + nomeDiferenca({ nome }) : '');

// ---------------------------------------------------------------- setas de norte (galeria de setas, como os logotipos)
const norte = criarFormularioSvg({ kind: 'nortes', p: 'norte', textos: {
    carregado: 'Seta carregada',
    adicionado: (nome) => 'Seta "' + nome + '" adicionada. Ela aparece no fim da galeria de setas de norte, marcada com *.',
    atualizado: (nome) => 'Seta "' + nome + '" atualizada.',
} });

// ---------------------------------------------------------------- modelos de camada (legendas) e fontes
const ROTULO_TIPO = Object.fromEntries(TIPOS_GEOM);
const rotuloPadrao = (tipo, k) => ((PADROES[tipo] || []).find(([x]) => x === k) || [0, k])[1];
const modelosOficiais = () => hooks.legendas().map(m => normalizarModelo(m, false)).filter(Boolean);
const descModelo = (m) => [ROTULO_TIPO[m.tipo], rotuloPadrao(m.tipo, m.padrao), m.cor].filter(Boolean).join(' · ');
/** Amostra do traço (a cor automática aparece em cinza) */
const iconeModelo = (m) => simboloSvg(estiloDe({ padrao: m.padrao, ponto: m.padrao, cor: m.cor || COR_PRINCIPAL, preenchimento: m.preenchimento, transparencia: m.transparencia, largura: m.largura, tamanho: m.tamanho }, 1), m.tipo, { largura: '26px', altura: '13px' });

const tipoLegenda = () => $('settings-legenda-tipo').value || 'poligono';

function opcoesTipoLegenda() {
    $('settings-legenda-padrao-rotulo').textContent = tipoLegenda() === 'ponto' ? 'Padrão do ponto' : 'Padrão do traço';
    opcoesPadrao($('settings-legenda-padrao'), tipoLegenda(), $('settings-legenda-padrao').value);
    mostrarFillLegenda();
}

/** Cor do preenchimento: polígono preenchido ou ponto (que não tem transparência); tamanho só no ponto */
function mostrarFillLegenda() {
    const ponto = tipoLegenda() === 'ponto';
    $('settings-legenda-tamanho-campo').hidden = !ponto;
    $('settings-legenda-fill-bloco').hidden = !((tipoLegenda() === 'poligono' && preenche($('settings-legenda-padrao').value)) || ponto);
    $('settings-legenda-transp-campo').hidden = ponto;
}

/**
 * Fontes oferecidas, como { chave, nome }: as do aplicativo (ou a versão do usuário que as substitui, com a chave do original) e as
 * cadastradas em Configurações > Fontes, na ordem de lá e sem as ocultas. `chave` é a da estrela de padrão e do arranjo.
 */
export const fontesEfetivas = () => arranjar('fontes', entradasEfetivas(hooks.fontes(), userCatalog().fontes, { id: f => f, converter: u => u.name }), e => e.chave)
    .map(e => ({ chave: e.chave, nome: e.item }));

/** Sugestões do campo Fonte do card 9: os textos de fontesEfetivas, sem repetir */
export function fontesSugeridas() {
    const vistos = new Set(), out = [];
    fontesEfetivas().map(e => e.nome)
        .forEach(f => { const t = String(f || '').trim(), k = t.toLowerCase(); if (t && !vistos.has(k)) { vistos.add(k); out.push(t); } });
    return out;
}

function fillLegenda(l) {
    $('settings-legenda-texto').value = l.name;
    $('settings-legenda-tipo').value = l.tipo; refreshSelect($('settings-legenda-tipo'));
    $('settings-legenda-padrao').value = l.padrao; opcoesTipoLegenda();
    opcoesPadrao($('settings-legenda-padrao'), l.tipo, l.padrao);
    $('settings-legenda-cor').value = l.cor || COR_PRINCIPAL;
    $('settings-legenda-fill').value = l.preenchimento || l.cor || COR_PRINCIPAL;
    $('settings-legenda-transp').value = transpValida(l.transparencia);
    mostrarFillLegenda();
    $('settings-legenda-largura').value = l.largura || (l.tipo === 'ponto' ? LARGURA_PONTO : LARGURA_PRINCIPAL);
    $('settings-legenda-tamanho').value = l.tamanho || TAMANHO_PONTO;
    $('settings-legenda-texto').focus();
}

function clearLegenda() {
    $('settings-legenda-texto').value = '';
    $('settings-legenda-tipo').value = 'poligono'; refreshSelect($('settings-legenda-tipo'));
    opcoesPadrao($('settings-legenda-padrao'), 'poligono', ''); opcoesTipoLegenda();
    $('settings-legenda-cor').value = corNova(false, userCatalog().legendas.map(l => l.cor));
    $('settings-legenda-fill').value = $('settings-legenda-cor').value;
    $('settings-legenda-transp').value = TRANSP_PADRAO;
    $('settings-legenda-largura').value = LARGURA_PRINCIPAL;
    $('settings-legenda-tamanho').value = TAMANHO_PONTO;
    mostrarFillLegenda();
}

async function addLegenda() {
    const name = $('settings-legenda-texto').value.replace(/\s+/g, ' ').trim();
    if (!name) { message('settings-legenda-msg', 'Informe o nome da camada.', true); $('settings-legenda-texto').focus(); return; }
    const current = editingItem('legendas'), oficial = oficialAberto('legendas'), alvo = (current && current.substitui) || (oficial && oficial.id);
    if ((!current || current.name.toLowerCase() !== name.toLowerCase()) && modelosOficiais().some(l => l.id !== alvo && l.nome.toLowerCase() === name.toLowerCase())) { message('settings-legenda-msg', '"' + name + '" já vem cadastrado no aplicativo.', true); return; }
    try {
        await persist('legendas', current, { name, tipo: tipoLegenda(), padrao: $('settings-legenda-padrao').value, cor: $('settings-legenda-cor').value, preenchimento: $('settings-legenda-fill').value, transparencia: transpValida($('settings-legenda-transp').value), largura: larguraValida($('settings-legenda-largura').value) ?? '', tamanho: tipoLegenda() === 'ponto' ? (tamanhoValido($('settings-legenda-tamanho').value) ?? '') : '' });
        if (current || oficial) { finish('legendas', current); message('settings-legenda-msg', 'Modelo "' + name + '" atualizado.'); }
        else { clearLegenda(); message('settings-legenda-msg', 'Modelo "' + name + '" adicionado. Ele aparece em 1. Dados Vetoriais > editar camada > Modelo da camada.'); }
    } catch (err) { message('settings-legenda-msg', 'Não foi possível ' + (current ? 'atualizar' : 'adicionar') + ': ' + err.message, true); }
}

async function addFonte() {
    const name = $('settings-fonte-texto').value.replace(/\s+/g, ' ').trim();
    if (!name) { message('settings-fonte-msg', 'Informe a fonte.', true); $('settings-fonte-texto').focus(); return; }
    const current = editingItem('fontes'), oficial = oficialAberto('fontes'), alvo = (current && current.substitui) || (oficial && oficial.id);
    if (hooks.fontes().some(f => f !== alvo && f.toLowerCase() === name.toLowerCase())) { message('settings-fonte-msg', '"' + name + '" já vem cadastrada no aplicativo.', true); return; }
    try {
        await persist('fontes', current, { name });
        if (current || oficial) { finish('fontes', current); message('settings-fonte-msg', 'Fonte atualizada.'); }
        else { $('settings-fonte-texto').value = ''; message('settings-fonte-msg', 'Fonte "' + name + '" adicionada. Ela aparece como sugestão em 9. Fontes de Dados Cartográficos.'); }
    } catch (err) { message('settings-fonte-msg', 'Não foi possível ' + (current || oficial ? 'atualizar' : 'adicionar') + ': ' + err.message, true); }
}

// ---------------------------------------------------------------- dados
function fillDado(d) {
    $('settings-dado-nome').value = d.name; $('settings-dado-opcoes').value = d.opcoes;
}

function clearDado() {
    $('settings-dado-nome').value = ''; $('settings-dado-opcoes').value = '';
}

async function addDado() {
    const name = $('settings-dado-nome').value.trim();
    if (!name) { message('settings-dados-msg', 'Informe o nome do dado.', true); $('settings-dado-nome').focus(); return; }
    const current = editingItem('dados'), oficial = oficialAberto('dados'), alvo = (current && current.substitui) || (oficial && oficial.id);
    if (hooks.dados().some(d => d.rotulo !== alvo && d.rotulo.toLowerCase() === name.toLowerCase())) { message('settings-dados-msg', '"' + name + '" já vem cadastrado no aplicativo.', true); return; }
    try {
        await persist('dados', current, { name, bloco: 'dados', opcoes: $('settings-dado-opcoes').value });
        if (current || oficial) { finish('dados', current); message('settings-dados-msg', 'Dado "' + name + '" atualizado.'); }
        else { clearDado(); message('settings-dados-msg', 'Dado "' + name + '" adicionado. Ele aparece no seletor de 7. Dados.'); }
    } catch (err) { message('settings-dados-msg', 'Não foi possível ' + (current ? 'atualizar' : 'adicionar') + ': ' + err.message, true); }
}

// ---------------------------------------------------------------- modelos de layout
// O nome do modelo é definido no editor; aqui só se cria, importa, exporta e abre.
async function importModelo(input) {
    const chosen = await readChosen(input);
    if (!chosen) return;
    try {
        const it = await hooks.modelos.importar(chosen.text);
        message('settings-modelos-msg', 'Modelo "' + it.name + '" importado.');
    } catch (err) { message('settings-modelos-msg', 'Não foi possível importar: ' + err.message, true); }
}

function exportModelo() {
    const id = editingId.modelos; if (!id) return;
    const item = editingItem('modelos');
    const bruto = item ? item.modelo : hooks.modelos.oficial(id);
    if (!bruto) return;
    const { extends: _e, abstrato: _a, ...saida } = { ...bruto, id: 'meu-' + (item ? item.id.slice(2) : id) };
    baixarArquivo(saida.id + '.json', JSON.stringify(saida, null, 2), 'application/json');
}


const FORM = (label, p, fill, clear) => ({ label, msg: `settings-${p}-msg`, button: `settings-${p}-add`, cancel: `settings-${p}-cancel`, fill, clear });

/** Ordem das abas, da esquerda para a direita (os ids de configuracoes-abas.js) */
const ABAS = ['geral', 'medicoes', 'unidades', 'escalas', 'modelos', 'themes', 'stacs', 'composicoes', 'providers', 'logos', 'nortes', 'timbres', 'legendas', 'dados', 'fontes', 'people', 'roles'];


const extras = {
    forms: {
        stacs: FORM('serviço STAC', 'stac', fillStac, clearStac),
        composicoes: FORM('composição', 'composicao', fillComposicao, clearComposicao),
        nortes: FORM('seta de norte', 'norte', norte.fill, norte.clear),
        legendas: FORM('modelo de camada', 'legenda', fillLegenda, clearLegenda),
        modelos: FORM('modelo', 'modelos', () => {}, () => {}),
        fontes: FORM('fonte', 'fonte', (f) => { $('settings-fonte-texto').value = f.name; $('settings-fonte-texto').focus(); }, () => { $('settings-fonte-texto').value = ''; }),
        dados: FORM('dado', 'dados', fillDado, clearDado),
    },
    abreEditor: ['modelos'],
    // itens do aplicativo: os modelos (editor próprio) e os que se editam com a versão do usuário (a edição aberta não se perde ao redesenhar)
    oficiais: {
        modelos: (id) => hooks.modelos.oficiais().some(m => m.key === id), composicoes: (id) => hooks.composicoes().some(r => r.id === id),
        fontes: (id) => hooks.fontes().includes(id),
        stacs: (id) => hooks.stacs().some(f => f.id === id), legendas: (id) => modelosOficiais().some(m => m.id === id), dados: (id) => hooks.dados().some(d => d.rotulo === id),
    },
    especiais: { modelos: { mensagem: (m) => 'Modelo "' + m.name + '" em edição: use Exportar para gravar o arquivo.', abrir: (m) => hooks.modelos.abrirEditor(m) } },

    listas() {
        const c = userCatalog();
        renderList({
            listId: 'settings-stac-list', countId: 'settings-stac-count', kind: 'stacs',
            fixed: fixosEditaveis('stacs', mesclarOficiais(hooks.stacs(), c.stacs, { converter: stacSobreOficial }), { rotulo: f => f.nome + ' — ' + f.raiz, paraFormulario: stacParaFormulario }),
            items: proprios(c.stacs), empty: 'Nenhum serviço STAC.', removeTitle: 'Remover serviço STAC',
            padrao: { tipo: 'stacs', multi: false, oficiais: hooks.stacs().slice(0, 1).map(f => f.id), chaves: hooks.stacs().map(f => f.id), chave: s => s.id },
            arranjo: { tipo: 'stacs', chaves: hooks.stacs().map(f => f.id) },
            label: s => s.name + ' — ' + (parseStacRoot(s.url).host || s.url), tip: s => s.url
        });
        renderList({
            listId: 'settings-composicao-list', countId: 'settings-composicao-count', kind: 'composicoes',
            // as do aplicativo se editam: a versão do usuário as substitui (nucleo/util/substituicoes.js)
            fixed: fixosEditaveis('composicoes', mesclarOficiais(hooks.composicoes(), c.composicoes, { converter: composicaoParaReceita }),
                { rotulo: r => rotuloComposicao(r.nome, r), dica: resumoReceita, paraFormulario: r => ({ ...r, name: r.nome }) }),
            items: proprios(c.composicoes), empty: 'Nenhuma composição.', removeTitle: 'Remover composição',
            arranjo: { tipo: 'composicoes', chaves: hooks.composicoes().map(r => r.id) },
            label: r => rotuloComposicao(r.name, r), tip: r => resumoReceita(r)
        });
        renderList({
            listId: 'settings-norte-list', countId: 'settings-norte-count', kind: 'nortes', fixed: NORTES.map(n => n.name),
            items: c.nortes, empty: 'Nenhuma seta.', label: n => n.name, removeTitle: 'Remover seta',
            padrao: { tipo: 'nortes', multi: false, oficiais: listaNortes.padrao ? [listaNortes.padrao] : [], chaves: NORTES.map(n => n.id), chave: n => n.id },
            arranjo: { tipo: 'nortes', chaves: NORTES.map(n => n.id) },
            verFixo: async (i) => ({ name: NORTES[i].name, svg: await svgDe(norteUrl(NORTES[i])) }),
        });
        renderList({
            listId: 'settings-legenda-list', countId: 'settings-legenda-count', kind: 'legendas',
            fixed: fixosEditaveis('legendas', mesclarOficiais(modelosOficiais(), c.legendas, { converter: u => normalizarModelo({ ...u, id: u.substitui }, true) }),
                { rotulo: m => m.nome, dica: descModelo, icone: iconeModelo, paraFormulario: m => ({ ...m, name: m.nome }) }),
            items: proprios(c.legendas), empty: 'Nenhum modelo de camada.', removeTitle: 'Remover modelo de camada',
            arranjo: { tipo: 'legendas', chaves: modelosOficiais().map(m => m.id) },
            label: l => l.name, tip: l => descModelo(l), icon: l => iconeModelo(l)
        });
        renderList({
            listId: 'settings-fonte-list', countId: 'settings-fonte-count', kind: 'fontes',
            // as do aplicativo se editam: a versão do usuário as substitui (nucleo/util/substituicoes.js)
            fixed: fixosEditaveis('fontes', mesclarOficiais(hooks.fontes(), c.fontes, { id: f => f, converter: u => u.name }), { id: f => f, rotulo: f => f, paraFormulario: f => ({ name: f }) }),
            items: proprios(c.fontes), empty: 'Nenhuma fonte.', label: f => f.name, removeTitle: 'Remover fonte',
            padrao: { tipo: 'fontes', multi: true, oficiais: hooks.fontesPadrao(), chaves: hooks.fontes(), chave: f => f.id },
            arranjo: { tipo: 'fontes', chaves: hooks.fontes() }
        });
        renderList({
            listId: 'settings-dados-list', countId: 'settings-dados-count', kind: 'dados',
            fixed: fixosEditaveis('dados', mesclarOficiais(hooks.dados(), c.dados, { id: d => d.rotulo, converter: (u, o) => ({ ...o, rotulo: u.name, opcoes: u.opcoes ? u.opcoes.split(', ') : [] }) }),
                { id: d => d.rotulo, rotulo: d => d.rotulo, dica: d => (d.opcoes || []).length ? 'Opções: ' + d.opcoes.join(', ') : d.rotulo, paraFormulario: d => ({ name: d.rotulo, opcoes: (d.opcoes || []).join(', ') }) }),
            items: proprios(c.dados), empty: 'Nenhum dado.', label: d => d.name, removeTitle: 'Remover dado',
            tip: d => d.opcoes ? 'Opções: ' + d.opcoes : d.name,
            padrao: { tipo: 'dados', multi: true, oficiais: hooks.dados().filter(d => d.padrao).map(d => d.rotulo), chaves: hooks.dados().map(d => d.rotulo), chave: d => d.id },
            arranjo: { tipo: 'dados', chaves: hooks.dados().map(d => d.rotulo) }
        });
        renderList({
            listId: 'settings-modelos-list', countId: 'settings-modelos-count', kind: 'modelos',
            fixed: hooks.modelos.oficiais().map(m => m.label), items: c.modelos, empty: 'Nenhum modelo próprio.', label: m => m.name, removeTitle: 'Remover modelo',
            tip: m => m.name + ' — ' + m.modelo.pagina.tamanho + ' ' + m.modelo.pagina.orientacao,
            padrao: { tipo: 'modelos', multi: false, oficiais: hooks.modelos.padrao ? [hooks.modelos.padrao()] : [], chaves: hooks.modelos.oficiais().map(m => m.key), chave: m => m.id },
            arranjo: { tipo: 'modelos', chaves: hooks.modelos.oficiais().map(m => m.key) }
        });
    },

    sincronizar() { $('settings-modelos-export').disabled = !editingId.modelos; },

    iniciar() {
        norte.iniciar();
        $('settings-stac-add').addEventListener('click', addStac);
        $('settings-stac-test').addEventListener('click', testStac);
        preencherRampas();
        initSelects($('settings-panel-composicoes'));
        $('settings-composicao-tipo').addEventListener('change', mostrarTipoComposicao);
        $('settings-composicao-dif').addEventListener('change', mostrarTipoComposicao);
        $('settings-composicao-add').addEventListener('click', addComposicao);
        clearComposicao();
        $('settings-legenda-tipo').innerHTML = TIPOS_GEOM.map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
        initSelects($('settings-panel-legendas'));
        $('settings-legenda-tipo').addEventListener('change', opcoesTipoLegenda);
        $('settings-legenda-padrao').addEventListener('change', mostrarFillLegenda);
        clearLegenda();
        $('settings-legenda-add').addEventListener('click', addLegenda);
        $('settings-fonte-add').addEventListener('click', addFonte);
        $('settings-dado-nome').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('settings-dados-add').click(); } });
        $('settings-dados-add').addEventListener('click', addDado);
        $('settings-modelos-add').addEventListener('click', () => hooks.modelos.novo());
        $('settings-modelos-import').addEventListener('change', (e) => importModelo(e.target));
        $('settings-modelos-export').addEventListener('click', exportModelo);
        [['settings-legenda-texto', 'settings-legenda-add'], ['settings-fonte-texto', 'settings-fonte-add'], ['settings-composicao-name', 'settings-composicao-add']].forEach(([f, b]) => $(f).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $(b).click(); } }));
    },
};

/**
 * Recebe funções que devolvem os itens oficiais (itens/): `stacs` (fontes.json do STAC), `composicoes` (receitas de
 * itens/stac/composicoes.json), `legendas` (modelos de camada
 * {id, nome, tipo, padrao, cor, fonte}), `fontes` (textos, sugestões do campo Fonte), `fontesPadrao`, `dados` e `modelos` (modelos de layout)
 */
export function initUserSettings({ stacs = () => [], composicoes = () => [], rampas = () => [], legendas = () => [], fontes = () => [], fontesPadrao = () => [], dados = () => [], modelos = {} } = {}) {
    hooks.modelos = { ...hooks.modelos, ...modelos };
    Object.assign(hooks, { stacs, composicoes, rampas, legendas, fontes, fontesPadrao, dados });
    iniciarJanelaComum({
        abas: ABAS,
        textos: { secaoTemas: '2. Estilo Visual e Cores', secaoResponsavel: '11. Responsável', secaoCabecalho: '6. Cabeçalho', destinoMapaBase: 'Ele já está em 4. Imagens (STAC) > Mapa base, marcado com *.' },
        padroes: { logos: true, themes: true, providers: true, timbres: true },
        provedores: { oficiais: () => XYZ_OFICIAIS, padrao: () => XYZ_PADRAO },
        extras,
    });
}

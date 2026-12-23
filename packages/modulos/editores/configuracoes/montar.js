/**
 * Monta o HTML da janela de Configurações a partir de uma descrição. Cada aplicativo descreve as suas abas (js/ui/configuracoes/configuracoes-abas.js) e este
 * módulo cria o <dialog>, as abas e os painéis, de modo que as abas comuns e as próprias de cada app saem do mesmo código. Os ids são os da
 * convenção de `janela.js` (settings-tab-<aba>, settings-panel-<aba>); os dos campos e botões vêm da descrição.
 *
 *   montarConfiguracoes({ abas: [{ id, rotulo, blocos: [...] }], nota: 'texto do rodapé' })
 *
 * Blocos de um painel, na ordem em que aparecem:
 *   { nota: 'html' }                              parágrafo de texto
 *   { estrela: 'html' }                           "A estrela ★ marca <html>" (aba com itens padrão)
 *   { sub: 'Texto' }                              subtítulo
 *   { campo: { id, rotulo, tipo: 'texto'|'multilinha'|'numero'|'cor', dica, max, linhas, attrs, classe, idCampo, oculto, idRotulo } }
 *   { selecao: { id, rotulo, opcoes: [[valor, texto]], padrao, idRotulo, idCampo, oculto } }
 *   { marcar: { id, rotulo, idCampo, oculto } }   caixa de marcar (br-checkbox)
 *   { par: { id, campos: [campo | { selecao }, ...] } }   campos lado a lado (um item { selecao: {...} } vira select)
 *   { grade: { titulos: [texto, ...], linhas: [[{ marcar } | { selecao } | { campo }, ...], ...] } }   grade alinhada em 2 colunas, com os
 *                                                 títulos em cima (sem `titulos`, só os rótulos dos campos); o campo com `semRotulo` fica só com o nome acessível (attrs aria-label)
 *   { botoes: [{ id, rotulo, estilo: 'primario', oculto, desabilitado, arquivo: '.css,text/css' }] }
 *   { msg: 'id' }                                 linha de mensagem
 *   { lista: { titulo, contagem, lista } }        título com contador e a lista (ids do contador e da lista)
 *   { svg: { p, carregar, vazio, nome } }        escolha de um SVG (arquivo, nome e miniatura), ids settings-<p>-preview|preview-empty|file-name|file|name;
 *                                                 textos: o do botão (carregar), o da miniatura sem SVG (vazio) e o rótulo do nome
 */

/** Cria um elemento: h('div', { class: 'x', hidden: true }, filho, ...); texto vira nó de texto */
function h(tag, attrs = {}, ...filhos) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v === false || v === undefined || v === null) continue;
        el.setAttribute(k, v === true ? '' : v);
    }
    filhos.flat().forEach(f => el.append(f));
    return el;
}
const comHtml = (el, html) => { el.innerHTML = html; return el; };

const ICONE_ESTRELA = '<span aria-hidden="true" class="icone icone-star camada-estrela-inline"></span>';

function campo(c) {
    const { id, rotulo, tipo = 'texto', dica, max, linhas, attrs = {}, classe = '', idCampo, oculto, idRotulo, semRotulo } = c;
    const rot = semRotulo ? [] : comHtml(h('label', { for: id, id: idRotulo }), rotulo);
    let entrada;
    if (tipo === 'multilinha') entrada = h('textarea', { autocomplete: 'off', id, maxlength: max, rows: linhas, ...attrs });
    else if (tipo === 'cor') entrada = h('input', { class: 'br-cor', id, type: 'color', ...attrs });
    else if (tipo === 'numero') entrada = h('input', { id, type: 'number', ...attrs });
    else entrada = h('input', { autocomplete: 'off', id, maxlength: max, placeholder: dica, type: 'text', ...attrs });
    return h('div', { class: ('br-input small ' + (tipo === 'multilinha' ? 'multilinha ' : '') + classe).trim(), id: idCampo, hidden: oculto }, rot, entrada);
}

function selecao({ id, rotulo, opcoes, padrao, idRotulo, idCampo, oculto }) {
    const sel = h('select', { 'data-br-select': true, id }, opcoes.map(([v, t]) => h('option', { value: v, selected: v === padrao }, t)));
    return h('div', { class: 'select-field', id: idCampo, hidden: oculto }, h('label', { for: id, id: idRotulo }, rotulo), sel);
}

function marcar({ id, rotulo, idCampo, oculto }) {
    return h('div', { class: 'br-checkbox small', id: idCampo, hidden: oculto }, h('input', { id, type: 'checkbox' }), comHtml(h('label', { for: id }), rotulo));
}

/** Botões de uma aba. O rótulo é curto (o contexto é a aba: "Importar", não "Importar tema"); `nome`, se houver, é o nome
 *  completo, dado como title (dica) e aria-label (leitor de tela). Com `arquivo`, o botão abre o seletor de arquivo. */
function botoes(lista) {
    return h('div', { class: 'settings-buttons' }, lista.map(b => {
        const cls = 'br-button ' + (b.estilo === 'primario' ? 'primary' : 'secondary') + ' small';
        const nome = { title: b.nome, 'aria-label': b.nome };
        if (b.arquivo) {
            const entrada = h('input', { accept: b.arquivo, hidden: true, id: b.id, type: 'file', 'aria-label': b.nome });
            return h('label', { class: cls, for: b.id, style: 'cursor:pointer', ...nome }, b.rotulo, entrada);
        }
        return h('button', { class: cls, hidden: b.oculto, disabled: b.desabilitado, id: b.id, type: 'button', ...nome }, b.rotulo);
    }));
}

function lista({ titulo, contagem, lista: id }) {
    return h('div', { class: 'queue-container' },
        h('div', { class: 'queue-header-bar' }, h('span', { id: contagem }, titulo + ' (0)')),
        h('div', { class: 'queue-items br-list', id }));
}

function svg({ p, carregar = 'Carregar', carregarNome, vazio, nome }) {
    return h('div', { class: 'logo-picker settings-logo-picker' },
        h('div', { class: 'logo-preview' },
            h('div', { class: 'logo-preview-box' },
                h('img', { alt: 'SVG carregado', hidden: true, id: `settings-${p}-preview` }),
                h('span', { class: 'logo-preview-empty', id: `settings-${p}-preview-empty` }, vazio)),
            h('span', { class: 'logo-name', id: `settings-${p}-file-name` }, ' ')),
        h('div', { class: 'logo-picker-actions' },
            h('label', { class: 'drop-btn', title: carregarNome, 'aria-label': carregarNome },
                h('span', { class: 'drop-btn-title' }, carregar),
                h('span', { class: 'drop-btn-sub' }, 'SVG com xmlns e viewBox, até 512 KB'),
                h('input', { accept: '.svg,image/svg+xml', hidden: true, id: `settings-${p}-file`, type: 'file' })),
            campo({ id: `settings-${p}-name`, rotulo: nome, max: 60, dica: 'Se vazio, vale o nome do arquivo' })));
}

/** Grade de 2 colunas: a linha dos títulos (o primeiro, título do grupo) e as linhas de itens */
function grade({ titulos = [], linhas }) {
    return h('div', { class: 'settings-grade' },
        titulos.map((t, i) => h(i ? 'span' : 'h4', { class: 'settings-grade-titulo' }, t)),
        linhas.flat().map(c => c.marcar ? marcar(c.marcar) : c.selecao ? selecao(c.selecao) : campo(c.campo)));
}

function bloco(b) {
    if (b.nota) return comHtml(h('p', { class: 'report-info' }), b.nota);
    if (b.estrela) return comHtml(h('p', { class: 'report-info settings-estrela-nota' }), 'A estrela ' + ICONE_ESTRELA + ' marca ' + b.estrela);
    if (b.sub) return h('h3', { class: 'settings-sub' }, b.sub);
    if (b.campo) return campo(b.campo);
    if (b.selecao) return selecao(b.selecao);
    if (b.marcar) return marcar(b.marcar);
    if (b.par) return h('div', { class: 'camada-par', id: b.par.id }, b.par.campos.map(c => c.selecao ? selecao(c.selecao) : campo(c)));
    if (b.grade) return grade(b.grade);
    if (b.botoes) return botoes(b.botoes);
    if (b.msg) return h('p', { class: 'report-info', id: b.msg, role: 'status' });
    if (b.lista) return lista(b.lista);
    if (b.svg) return svg(b.svg);
    throw new Error('bloco desconhecido: ' + JSON.stringify(b));
}

/**
 * Fim de uma aba de cadastro: Restaurar padrão (só na versão do usuário de um item do aplicativo), Cancelar (só na
 * edição), Adicionar, mensagem e lista. Ids: settings-<p>-restaurar|cancel|add|msg|count|list
 */
export const fimCadastro = (p, titulo) => [
    { botoes: [{ id: `settings-${p}-restaurar`, rotulo: 'Restaurar padrão', nome: 'Restaurar o padrão do aplicativo (apaga a sua versão)', oculto: true }, { id: `settings-${p}-cancel`, rotulo: 'Cancelar', oculto: true }, { id: `settings-${p}-add`, rotulo: 'Adicionar' }] },
    { msg: `settings-${p}-msg` },
    { lista: { titulo, contagem: `settings-${p}-count`, lista: `settings-${p}-list` } },
];

/** Fim de uma aba de itens que também se importam e exportam (arquivo): Criar, Importar, Exportar e Cancelar (o `item`,
 *  ex.: 'tema', só entra no nome completo, que é a dica e o aria-label) */
export const fimArquivos = (p, item, aceita, titulo) => [
    { botoes: [
        { id: `settings-${p}-cancel`, rotulo: 'Cancelar', oculto: true },
        { id: `settings-${p}-export`, rotulo: 'Exportar', nome: 'Exportar ' + item, desabilitado: true },
        { id: `settings-${p}-import`, rotulo: 'Importar', nome: 'Importar ' + item, arquivo: aceita },
        { id: `settings-${p}-add`, rotulo: 'Criar', nome: 'Criar ' + item, estilo: 'primario' },
    ] },
    { msg: `settings-${p}-msg` },
    { lista: { titulo, contagem: `settings-${p}-count`, lista: `settings-${p}-list` } },
];

/** Cria o <dialog> de Configurações (aba inicial = a primeira) e o põe no fim do <body> */
export function montarConfiguracoes({ abas, nota = 'Este navegador não guarda dados do site: os itens valem só nesta sessão.' }) {
    const abaDe = (a, i) => h('button', { 'aria-controls': 'settings-panel-' + a.id, 'aria-selected': String(i === 0), class: 'settings-tab' + (i === 0 ? ' is-active' : ''), id: 'settings-tab-' + a.id, role: 'tab', tabindex: i === 0 ? undefined : '-1', type: 'button' }, a.rotulo);
    const painelDe = (a, i) => h('section', { 'aria-labelledby': 'settings-tab-' + a.id, class: 'settings-panel', hidden: i !== 0, id: 'settings-panel-' + a.id, role: 'tabpanel' }, a.blocos.map(bloco));
    const dlg = h('dialog', { 'aria-labelledby': 'settings-title', class: 'help-dialog settings-dialog', id: 'settings-dialog' },
        h('div', { class: 'br-modal auto' },
            h('div', { class: 'br-modal-header' },
                h('h2', { class: 'modal-title', id: 'settings-title' }, 'Configurações'),
                comHtml(h('button', { 'aria-label': 'Fechar configurações', class: 'br-button close circle', id: 'settings-close', type: 'button' }), '<span aria-hidden="true" class="icone icone-xmark"></span>')),
            h('div', { class: 'br-modal-body settings-body' },
                h('div', { 'aria-label': 'Itens personalizados', class: 'settings-tabs', role: 'tablist' }, abas.map(abaDe)),
                h('div', { class: 'settings-panels' }, abas.map(painelDe))),
            h('div', { class: 'settings-footer' }, h('p', { class: 'report-info', hidden: true, id: 'settings-persist-note' }, nota))));
    document.body.append(dlg);
}

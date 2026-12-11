import { criarEstado } from './editor-modelos-estado.js';
import { montarBiblioteca, ligarDicas } from './biblioteca.js';
import { montarLista } from './blocos-lista.js';
import { montarPropriedades } from './propriedades.js';
import { criarCanvas } from './canvas.js';
import { validateModelo, rotuloBloco } from '../../nucleo/layout/model.js';
import { gradeDe } from '../../nucleo/layout/model.js';
import { esc } from '../../nucleo/util/texto.js';
import { initSelects, refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { criarAlternador, TELA_PEQUENA } from '#interface/componentes/painel-alternar.js';

/**
 * Editor de layout por blocos: janela aberta a partir de Configurações › Modelos.
 * Coluna esquerda: configurações (nome, páginas), caixa de ferramentas e lista de blocos e propriedades do bloco; direita: canvas.
 * Este arquivo só monta a janela e liga os módulos (estado, biblioteca, lista, propriedades, canvas).
 * Em tela pequena (abaixo de 992 px) as duas colunas viram painéis por cima do canvas, um aberto por vez: o da esquerda
 * (botão sanduíche) abre com o editor; o da direita (botão ferramentas) começa fechado. Esc recolhe o aberto.
 * Desfazer e refazer flutuam no canto de cima à esquerda do canvas; zoom e Ajustar, na barra de zoom flutuante dos apps
 * (.viewport-toolbar, viewer.css), no canto de cima à direita. A página começa abaixo deles (--ui-visor-folga).
 *
 * @param {object} o
 * @param {(m:object) => {pagina:{w,h}, paginas:string[], mapa:number[]}} o.paginas páginas do layout (HTML) para o modelo
 * @param {(m:object, id:string|null) => Promise<object>} o.salvar grava o modelo (atualiza o item `id` ou cria um novo)
 * @param {(raw:object) => Promise<object>} o.resolver resolve `extends` de um JSON importado
 * @param {() => {id:string, nome:string}[]} o.bases modelos que o modelo novo pode usar como ponto de partida
 * @param {(id:string) => Promise<object>} o.base devolve uma cópia do modelo `id` (ou a página em branco, se vazio)
 * @param {(msg:string) => void} o.aviso
 * @param {(msg:string) => void} o.erro     falha (importar, partir de um modelo): aviso vermelho que fica até ser fechado
 */
export function initEditor(o) {
    const dlg = document.createElement('dialog');
    dlg.className = 'help-dialog editor-dialog'; dlg.id = 'editor-layout'; dlg.setAttribute('aria-labelledby', 'ed-title');
    dlg.innerHTML = `<div class="br-modal auto"><div class="br-modal-header"><h2 class="modal-title" id="ed-title">Editor de layout</h2>
<button aria-label="Fechar editor" class="br-button close circle" id="ed-close" type="button"><span aria-hidden="true" class="icone icone-xmark"></span></button></div>
<div class="br-message success ed-barra-msg" id="ed-barra-msg" role="status" hidden><div class="icon"><span class="icone ed-msg-ic icone-circle-check" aria-hidden="true"></span></div><div class="content"><span class="message-body" id="ed-msg-txt"></span></div><div class="close"><button type="button" class="br-button circle small" id="ed-msg-x" aria-label="Fechar mensagem"><span class="icone icone-xmark" aria-hidden="true"></span></button></div></div>
<div class="br-modal-body ed-body">
<aside class="ed-esq" id="ed-esq"><section class="ed-cfg"><h3>Configurações</h3>
<div class="br-input small ed-nome"><label for="ed-nome">Nome do modelo</label><input id="ed-nome" type="text" maxlength="60" autocomplete="off" placeholder="Ex.: Embargo A4 paisagem"></div>
<div class="select-field ed-nome" id="ed-base-campo"><label for="ed-base">A partir do modelo</label><select data-br-select id="ed-base"></select></div>
<div class="ed-inserir"><div class="br-input small ed-nome"><label for="ed-pag-nome">Inserir página</label><input id="ed-pag-nome" type="text" maxlength="40" autocomplete="off" placeholder="Nome da página (opcional)"></div><button class="br-button secondary small" id="ed-pag-add" type="button">Inserir</button></div>
<div class="br-table small camadas-tabela ed-pags"><div class="table-wrapper"><table aria-label="Páginas do modelo"><thead><tr><th class="col-camada" scope="col">Página</th><th class="col-acoes" scope="col"></th></tr></thead><tbody id="ed-pags"></tbody></table></div></div></section>
<div class="ed-rodape"><p class="ed-info" id="ed-info">Arraste os blocos no canvas; use as alças para redimensionar. Ctrl + roda do mouse: zoom.</p><div class="ed-btns"><button class="br-button secondary small" id="ed-importar" type="button">Importar JSON</button><input accept=".json,application/json" hidden id="ed-arquivo" type="file"/><button class="br-button primary small" id="ed-salvar" type="button">Salvar</button></div></div></aside>
<main class="ed-area"><div class="ed-barra"><span id="ed-msg" class="ed-msg"></span></div>
<div class="ed-vp-caixa"><div class="ed-vp" id="ed-vp"></div>
<div class="viewport-toolbar ed-desfazer" role="toolbar" aria-label="Desfazer e refazer">
<button class="toolbar-btn" id="ed-undo" type="button" title="Desfazer (Ctrl+Z)" aria-label="Desfazer">${iconeHtml('rotate-left')}</button><button class="toolbar-btn" id="ed-redo" type="button" title="Refazer (Ctrl+Y)" aria-label="Refazer">${iconeHtml('rotate-right')}</button></div>
<div class="viewport-toolbar barra-flutuante ed-zoom-barra" role="toolbar" aria-label="Zoom">
<div class="zoom-grupo" role="group" aria-label="Nível de zoom"><button class="toolbar-btn" id="ed-zp" type="button" title="Aumentar Zoom (Ctrl + roda do mouse)">${iconeHtml('plus')}</button><span class="toolbar-zoom" id="ed-zoom">100%</span><button class="toolbar-btn" id="ed-zm" type="button" title="Diminuir Zoom (Ctrl + roda do mouse)">${iconeHtml('minus')}</button></div>
<div class="toolbar-sep"></div><button class="toolbar-btn" id="ed-fit" type="button" title="Ajustar a Página à Tela">Ajustar</button></div></div></main>
<aside class="ed-lateral" id="ed-lateral"><section class="ed-bib"><h3>Caixa de ferramentas</h3><div id="ed-bib" class="ed-bib-lista"></div></section>
<section class="ed-blocos"><h3>Lista de blocos</h3><ul id="ed-lista" class="ed-lista"></ul></section>
<section class="ed-prop"><h3>Propriedades do bloco</h3><div id="ed-props" class="ed-props"></div></section></aside></div></div>`;
    document.body.appendChild(dlg);
    initSelects(dlg);   // 'A partir do modelo' (as opções são postas em abrir())
    const $ = (id) => dlg.querySelector('#' + id);
    const mostrarZoom = () => { $('ed-zoom').textContent = canvas.zoomPct() + '%'; };

    // tela pequena: as duas colunas são painéis por cima do canvas; abrir um fecha o outro
    const paineis = {};
    const exclusivo = (qual) => (aberto) => { if (aberto) Object.entries(paineis).forEach(([k, p]) => { if (k !== qual && p.aberto()) p.definir(false); }); };
    paineis.esq = criarAlternador({ painel: $('ed-esq'), icones: ['bars', 'arrow-left'], rotulos: ['Mostrar configurações', 'Ocultar configurações'], aoMudar: exclusivo('esq') });
    paineis.dir = criarAlternador({ painel: $('ed-lateral'), icones: ['tools', 'arrow-right'], rotulos: ['Mostrar ferramentas e propriedades', 'Ocultar ferramentas e propriedades'], classe: 'ed-alternar-dir', aoMudar: exclusivo('dir') });
    $('ed-esq').before(paineis.esq.botao, paineis.dir.botao);
    let estado = null, canvas = null, alvoId = null, original = null, estouros = [], depoisForm = false;

    function atualizar() {
        if (!estado) return;
        montarBiblioteca($('ed-bib'), estado, (t) => estado.adicionar(t));
        montarLista($('ed-lista'), estado);
        if (!depoisForm) montarPropriedades($('ed-props'), estado, o.aviso);
        const v = estado.paginasVista();
        const ativo = document.activeElement, focoPag = $('ed-pags').contains(ativo) && ativo.matches('tr[data-id]') ? ativo.dataset.id : null;
        $('ed-pags').innerHTML = v.map(p => `<tr class="camada-linha${p.id === estado.vista ? ' is-selected' : ''}" data-id="${esc(p.id)}" tabindex="0"${p.id === estado.vista ? ' aria-current="true"' : ''} title="${p.tabela ? 'Página das tabelas (criada pelo bloco Tabela de dados)' : ''}"><td class="col-camada">${esc(p.nome)}</td><td class="col-acoes">${p.fixa || p.tabela ? '' : `<button class="br-button circle small camada-btn is-excluir" data-acao="del-pag" type="button" aria-label="Excluir ${esc(p.nome)}" title="Excluir a página e os blocos dela">${iconeHtml('trash-can')}</button>`}</td></tr>`).join('');
        if (focoPag) [...$('ed-pags').querySelectorAll('tr[data-id]')].find(tr => tr.dataset.id === focoPag)?.focus();
        canvas.render();
        mostrarZoom();
        const p = estado.hist.pode();
        $('ed-undo').disabled = !p.desfazer; $('ed-redo').disabled = !p.refazer;
        const prob = estado.problemas().filter(x => !/^nome do modelo/.test(x));
        if (!estado.modelo.nome || !estado.modelo.nome.trim()) prob.unshift('Informe o nome do modelo');
        $('ed-msg').innerHTML = (prob.length ? `<span class="ed-prob">${esc(prob[0])}${prob.length > 1 ? ` (+${prob.length - 1})` : ''}</span> ` : '')
            + (estouros.length ? `<span class="ed-aviso">Conteúdo não cabe: ${estouros.map(id => { const b = estado.bloco(id); return esc(b ? rotuloBloco(b) : id); }).join(', ')}</span>` : '');
        $('ed-salvar').disabled = prob.length > 0;
    }
    // alterações feitas dentro do formulário não o recriam (o foco do campo é mantido)
    const mudou = () => { atualizar(); };
    const aoFormulario = (ev) => { if (ev.target.closest('#ed-props')) { depoisForm = ev.type === 'input'; setTimeout(() => { depoisForm = false; }, 0); } };
    $('ed-props').addEventListener('input', aoFormulario, true);

    function iniciar(modelo, id) {
        alvoId = id; original = structuredClone(modelo);
        estado = criarEstado(modelo, mudou);
        canvas = criarCanvas($('ed-vp'), estado, {
            paginas: o.paginas,
            aoRenderizar: (e) => { estouros = e; },
            aoGeometria: (bid, r) => { ['x', 'y', 'w', 'h'].forEach(k => { const i = dlg.querySelector('#bk-' + k); if (i && estado.selecionado === bid) i.value = r[k]; }); }
        });
    }

    // "A partir do modelo": troca o conteúdo do modelo novo pelo de um modelo existente (o padrão é a página em branco); Ctrl+Z desfaz
    $('ed-base').addEventListener('change', async () => {
        try {
            const m = await o.base($('ed-base').value);
            m.id = estado.modelo.id; m.nome = $('ed-nome').value;
            ['extends', 'abstrato', 'categoria'].forEach(k => { delete m[k]; });
            const prob = validateModelo(m).filter(x => !/^nome do modelo/.test(x));
            if (prob.length) throw new Error(prob.slice(0, 3).join('; '));
            estado.substituir(m); canvas.ajustar();
        } catch (e) { o.erro('Não foi possível partir deste modelo: ' + e.message); }
    });
    $('ed-nome').addEventListener('input', () => { estado.nome($('ed-nome').value, 'nome'); atualizar(); });
    $('ed-pags').addEventListener('click', (ev) => {
        const tr = ev.target.closest('tr[data-id]'); if (!tr) return;
        if (ev.target.closest('[data-acao="del-pag"]')) estado.removerPagina(tr.dataset.id); else estado.irParaVista(tr.dataset.id);
    });
    // teclado: Enter ou Espaço na linha (não no botão de excluir) mostra a página
    $('ed-pags').addEventListener('keydown', (ev) => {
        const tr = ev.target.closest('tr[data-id]');
        if (!tr || ev.target !== tr || (ev.key !== 'Enter' && ev.key !== ' ')) return;
        ev.preventDefault(); estado.irParaVista(tr.dataset.id);
    });
    const inserirPagina = () => { if (estado.adicionarPagina($('ed-pag-nome').value)) $('ed-pag-nome').value = ''; else o.aviso('Limite de páginas atingido.'); };
    $('ed-pag-add').addEventListener('click', inserirPagina);
    $('ed-pag-nome').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); inserirPagina(); } });
    ligarDicas($('ed-bib'));
    // desfazer, refazer e zoom: botões flutuantes sobre o canvas
    const ligar = (id, fn) => $(id).addEventListener('click', fn);
    ligar('ed-undo', () => estado.desfazer()); ligar('ed-redo', () => estado.refazer());
    ligar('ed-zm', () => { canvas.zoomOut(); mostrarZoom(); });
    ligar('ed-zp', () => { canvas.zoomIn(); mostrarZoom(); });
    ligar('ed-fit', () => { canvas.ajustar(); mostrarZoom(); });

    dlg.addEventListener('keydown', (ev) => {
        if (!estado) return;
        const campo = ev.target.closest('input,textarea,select');
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && !campo) { ev.preventDefault(); ev.shiftKey ? estado.refazer() : estado.desfazer(); return; }
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y' && !campo) { ev.preventDefault(); estado.refazer(); return; }
        if (campo || !estado.ehSelecionadoBloco()) return;
        const b = estado.bloco(estado.selecionado), g = gradeDe(estado.modelo.pagina), d = canvas.dims;
        if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); estado.remover(b.id); return; }
        const passo = (ev.shiftKey ? 5 : 1) * (g.snap ? 1 : 0.5), dx = { ArrowLeft: -1, ArrowRight: 1 }[ev.key] || 0, dy = { ArrowUp: -1, ArrowDown: 1 }[ev.key] || 0;
        if (!dx && !dy) return;
        ev.preventDefault();
        const sx = g.snap ? g.dx : 0.5, sy = g.snap ? g.dy : 0.5;
        const x = Math.min(Math.max(0, b.x + dx * (ev.shiftKey ? 5 : 1) * (g.snap ? sx : passo)), d.w - b.w), y = Math.min(Math.max(0, b.y + dy * (ev.shiftKey ? 5 : 1) * (g.snap ? sy : passo)), d.h - b.h);
        estado.geometria(b.id, { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }, 'seta');
    });

    /** Barra de mensagem no topo do editor (br-message do DS): sucesso (verde) ou erro (vermelho, anunciado na hora), some sozinha */
    let tBarra = 0;
    const barra = (txt, tipo = 'ok') => {
        const b = $('ed-barra-msg'); b.className = 'br-message ed-barra-msg ' + (tipo === 'ok' ? 'success' : 'danger'); b.hidden = false;
        b.setAttribute('role', tipo === 'ok' ? 'status' : 'alert');
        b.querySelector('.ed-msg-ic').className = 'icone ed-msg-ic icone-' + (tipo === 'ok' ? 'circle-check' : 'triangle-exclamation');
        $('ed-msg-txt').textContent = txt;
        clearTimeout(tBarra); tBarra = setTimeout(() => { b.hidden = true; }, tipo === 'ok' ? 4000 : 8000);
    };
    $('ed-msg-x').addEventListener('click', () => { $('ed-barra-msg').hidden = true; });
    $('ed-salvar').addEventListener('click', async () => {
        try {
            const m = structuredClone(estado.modelo); m.nome = (m.nome || '').trim();
            const r = await o.salvar(m, alvoId);
            if (r && r.id) alvoId = r.id;
            original = structuredClone(estado.modelo);
            barra('Modelo "' + m.nome + '" salvo na lista de modelos.', 'ok');
        } catch (e) { barra('Não foi possível salvar: ' + e.message, 'erro'); }
    });
    $('ed-importar').addEventListener('click', () => $('ed-arquivo').click());
    $('ed-arquivo').addEventListener('change', async (ev) => {
        const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
        try {
            const raw = JSON.parse(await f.text());
            const m = await o.resolver(raw);
            m.id = estado.modelo.id; if (!m.nome) m.nome = estado.modelo.nome;
            const prob = validateModelo(m);
            if (prob.length) throw new Error('Modelo inválido: ' + prob.slice(0, 3).join('; '));
            estado.substituir(m); $('ed-nome').value = m.nome;
        } catch (e) { o.erro('Não foi possível importar: ' + e.message); }
    });
    const fechar = () => { if (estado && estado.modificado(original) && !confirm('Há alterações não salvas. Fechar o editor mesmo assim?')) return; dlg.close(); };
    $('ed-close').addEventListener('click', fechar);
    dlg.addEventListener('cancel', (ev) => {
        ev.preventDefault();
        // em tela pequena, Esc primeiro recolhe o painel aberto
        const aberto = matchMedia(TELA_PEQUENA).matches && Object.values(paineis).find(p => p.aberto());
        if (aberto) { aberto.definir(false); aberto.botao.focus(); } else fechar();
    });
    window.addEventListener('resize', () => { if (dlg.open && canvas) canvas.ajustar(); });

    return {
        /** Abre o editor com uma cópia do modelo; `item` é o modelo do usuário a atualizar (ou null para um novo) */
        abrir(modelo, item) {
            const m = structuredClone(modelo);
            iniciar(m, item ? item.id : null);
            $('ed-nome').value = m.nome || ''; $('ed-pag-nome').value = '';
            $('ed-base-campo').hidden = !!item;   // só em modelo novo
            $('ed-base').replaceChildren(new Option('Página em branco', ''), ...o.bases().map(b => new Option(b.nome, b.id)));
            $('ed-base').value = ''; refreshSelect($('ed-base'));
            paineis.esq.definir(true);   // em tela pequena o editor abre com o painel da esquerda (e o da direita fechado)
            dlg.showModal();
            canvas.ajustar(); atualizar();
        },
        estado: () => estado
    };
}

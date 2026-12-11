import { setComboboxOptions } from '#interface/componentes/govbr-ds-mod/combobox/combobox.js';
import { semAcento } from '../nucleo/util/texto.js';
import { userCatalog } from '../persistencia/itens-usuario.js';
import { entradasEfetivas } from '#nucleo/util/substituicoes.js';
import { arranjar } from '../persistencia/padroes.js';
import { acharDado, inserirDado, lerDados, validarDado } from '../nucleo/util/dados-blocos.js';
import { resolverDado } from '../nucleo/util/dados-auto.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Cartão Dados: seletor (combobox) do tipo de dado + valor + Adicionar; a lista state.dados = [{ rotulo, valor, bloco }]
 * compõe os blocos Dados, Caracterização e CAR do layout. Os tipos vêm de itens/dados/dados.json e de
 * Configurações > Dados; um rótulo digitado que não existe no catálogo entra no bloco "Dados".
 */
let change = () => {};
let editando = '';   // rótulo do dado que está sendo editado ('' = adicionando)
const plano = semAcento;

/** O botão do formulário vira "Atualizar" enquanto um dado da lista está em edição */
function modoEdicao(rotulo) {
    editando = rotulo || '';
    $('dado-add').textContent = editando ? 'Atualizar' : 'Adicionar';
}

/** Leva o foco para o botão de editar do dado na lista (a tabela abaixo do formulário) */
function focarNaLista(rotulo) {
    const i = state.dados.findIndex(d => plano(d.rotulo) === plano(rotulo));
    const alvo = i >= 0 && $('dados-list').children[i] && $('dados-list').children[i].querySelector('.queue-item-edit');
    (alvo || $('dados-list')).focus();
}

/**
 * Tipos de dado oferecidos: { rotulo, bloco, opcoes[], chave } — os do aplicativo (ou a versão do usuário que os substitui, que pode ter
 * outro rótulo) e os do usuário, na ordem de Configurações e sem os ocultos lá. `chave`: o rótulo original do aplicativo ou o id do item
 * do usuário (a da estrela de padrão e do arranjo).
 */
export function catalogoDados() {
    const opcoes = (d) => d.opcoes ? d.opcoes.split(', ') : [];
    const seen = new Set();
    return arranjar('dados', entradasEfetivas(state.dadosOficiais, userCatalog().dados, { id: d => d.rotulo, converter: (d, o) => o ? { ...o, rotulo: d.name, opcoes: opcoes(d) } : { rotulo: d.name, bloco: d.bloco, opcoes: opcoes(d) } }), e => e.chave).map(e => ({ ...e.item, chave: e.chave })).filter(d => !seen.has(d.rotulo.toLowerCase()) && seen.add(d.rotulo.toLowerCase()));
}

/** Sugestões do campo Dado e, conforme o dado escolhido, as opções do campo Valor */
export function syncDadosOpcoes() {
    const cat = catalogoDados();
    setComboboxOptions($('dado-rotulo'), cat.map(d => d.rotulo));
    const d = acharDado($('dado-rotulo').value, cat);
    setComboboxOptions($('dado-valor'), d ? d.opcoes : []);
}

export function renderDados() {
        const list = $('dados-list');
    $('dados-count-label').textContent = 'Dados (' + state.dados.length + ')';
    $('dados-limpar').disabled = !state.dados.length;
    list.innerHTML = '';
    if (!state.dados.length) { list.innerHTML = '<div class="queue-empty-msg">Nenhum dado adicionado.</div>'; return; }
    const move = (from, to) => {
        if (to < 0 || to >= state.dados.length) return;
        const [r] = state.dados.splice(from, 1);
        state.dados.splice(to, 0, r);
        renderDados(); change();
    };
    state.dados.forEach((d, i) => {
        const item = document.createElement('div');
        item.className = 'br-item queue-item';
        const nm = document.createElement('span');
        nm.className = 'queue-item-name';
        const r = resolverDado(d, { st: state, doc: state.doc }) || { rotulo: d.rotulo, valor: '' };
        nm.textContent = r.rotulo + ': ' + (r.valor || (d.auto ? '(calculado quando houver dados vetoriais)' : '(preencher)'));
        nm.title = nm.textContent + (d.auto ? '\nCalculado automaticamente a partir dos dados vetoriais.' : '');
        const actions = document.createElement('span');
        actions.className = 'queue-item-actions';
        const mk = (icon, title, fn, cls) => {
            const b = document.createElement('span');
            b.className = cls; b.innerHTML = iconeHtml(icon); b.title = title;
            b.onclick = (e) => { e.stopPropagation(); fn(); };
            if (icon === 'edit') { b.tabIndex = 0; b.setAttribute('role', 'button'); b.setAttribute('aria-label', title + ': ' + d.rotulo); b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }; }
            return b;
        };
        // o botão de editar leva o dado para os campos de cima, para preencher ou mudar o valor (itens calculados não têm)
        if (!d.auto) actions.append(mk('edit', 'Editar dado', () => { $('dado-rotulo').value = d.rotulo; syncDadosOpcoes(); $('dado-valor').value = d.valor || ''; modoEdicao(d.rotulo); $('dado-valor').focus(); }, 'queue-item-move queue-item-edit'));
        actions.append(
            mk('chevron-up', 'Mover para cima', () => move(i, i - 1), 'queue-item-move'),
            mk('chevron-down', 'Mover para baixo', () => move(i, i + 1), 'queue-item-move'),
            mk('trash-can', 'Remover dado', () => { state.dados.splice(i, 1); renderDados(); change(); }, 'queue-item-remove'));
        item.append(nm, actions);
        list.appendChild(item);
    });
}

/** Mensagem de erro do campo Valor (vazia esconde) */
function erro(texto) {
    const p = $('dado-erro');
    definirFeedback(p, texto);
    $('dado-valor').setAttribute('aria-invalid', String(!!texto));
    $('dado-valor').closest('.br-input').classList.toggle('danger', !!texto);
}

function adicionar() {
    const rotulo = $('dado-rotulo').value.replace(/\s+/g, ' ').trim(), valor = $('dado-valor').value.replace(/\s+/g, ' ').trim();
    if (!rotulo) { showToast('Escolha ou digite o dado (ex.: Nome).', 2800, 'aviso'); $('dado-rotulo').focus(); return; }
    if (!valor) { showToast('Preencha o valor de "' + rotulo + '".', 2800, 'aviso'); $('dado-valor').focus(); return; }
    const v = validarDado(rotulo, valor);
    if (!v.ok) { erro(v.erro); $('dado-valor').focus(); return; }
    erro('');
    const tipo = acharDado(rotulo, catalogoDados());
    const r = inserirDado(state.dados, { rotulo: tipo ? tipo.rotulo : rotulo, valor: v.valor, bloco: tipo ? tipo.bloco : 'dados' });
    if (r === 'atualizado') showToast('"' + rotulo + '" atualizado.', 2800, 'sucesso');
    $('dado-rotulo').value = ''; $('dado-valor').value = '';
    modoEdicao('');
    syncDadosOpcoes();
    renderDados(); change();
    focarNaLista(tipo ? tipo.rotulo : rotulo);
}

export function restoreDados(j) { state.dados = lerDados(j.dados); renderDados(); }

export function initDados(onChange) {
    change = onChange;
    state.dados = state.dados || [];
    $('dado-add').addEventListener('click', adicionar);
    $('dado-rotulo').addEventListener('input', () => { syncDadosOpcoes(); erro(''); if (editando && plano($('dado-rotulo').value) !== plano(editando)) modoEdicao(''); });
    $('dado-valor').addEventListener('input', () => erro(''));
    $('dado-rotulo').addEventListener('change', syncDadosOpcoes);
    $('dado-rotulo').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('dado-valor').focus(); } });
    $('dado-valor').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } });
    $('dados-limpar').addEventListener('click', () => { state.dados = []; modoEdicao(''); renderDados(); change(); });
    syncDadosOpcoes(); renderDados();
}

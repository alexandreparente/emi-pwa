import { defaultRoleList } from '../../equipe/team.js';
import { defaultTimbreList } from '../../equipe/timbre.js';
import { addItem, cleanRole, cleanTimbre, cleanTimbreName, cssTemaOficial, limitesDeItem, modeloTema, officialThemes } from '../../nucleo/util/portas.js';
import { parseTileTemplate } from '../../nucleo/util/mapa-xyz.js';
import { svgToDataUrl, svgProblem } from '../../nucleo/util/svg.js';
import { validateThemeCss } from '../../nucleo/tema/theme-css.js';
import { baixarArquivo } from '../../../componentes/dom.js';
import { $, config, editingId, editingItem, finish, message, oficialAberto, persist, readChosen, registrar } from './base.js';

/**
 * Formulários das abas comuns da janela de Configurações: temas, logotipos, mapas base, equipe, cargos e timbres
 * (escolher o arquivo, preencher o formulário com um item aberto, limpar, adicionar/atualizar, importar e exportar).
 * Registram-se em `FORMS` (base.js), que diz, para cada tipo, onde ficam os botões e a mensagem.
 */

const falhou = (current, err) => 'Não foi possível ' + (current ? 'atualizar' : 'adicionar') + ': ' + err.message;

// ---------------------------------------------------------------- temas
// As variáveis do tema são editadas na janela do editor (js/editores/temas); aqui só se importa e exporta.

/** Importa um arquivo CSS de tema: o CSS é testado e, se passar, o tema entra na lista */
async function importTheme(input) {
    const chosen = await readChosen(input);
    if (!chosen) return;
    const tested = validateThemeCss(chosen.text, modeloTema().obrigatorias);
    const erro = (m) => message('settings-theme-msg', 'O CSS não passou no teste:\n- ' + m, true);
    if (!tested.ok) { erro(tested.problems.join('\n- ')); return; }
    if (officialThemes().some(t => t.id === tested.id)) { erro('O identificador "' + tested.id + '" já é de um tema do aplicativo. Troque-o em todos os seletores.'); return; }
    const name = chosen.name.replace(/\.css$/i, '').slice(0, 60);
    try {
        await addItem('themes', { id: tested.id, name, css: chosen.text });
        message('settings-theme-msg', 'Tema "' + name + '" importado: ele já está em ' + config.textos.secaoTemas + ', marcado com *.');
    } catch (err) { message('settings-theme-msg', 'Não foi possível importar: ' + err.message, true); }
}

/** Grava o tema escolhido na lista (oficial ou do usuário) como arquivo CSS */
async function exportTheme() {
    const id = editingId.themes;
    if (!id) return;
    const item = editingItem('themes');
    try { baixarArquivo(id + '.css', item ? item.css : await cssTemaOficial(id), 'text/css'); }
    catch (err) { message('settings-theme-msg', 'Não foi possível exportar o tema: ' + err.message, true); }
}

// ---------------------------------------------------------------- logotipos

/** SVG carregado, ainda não adicionado: { name, text } */
let pendingLogo = null;

function showPendingLogo() {
    const img = $('settings-logo-preview');
    $('settings-logo-preview-empty').hidden = !!pendingLogo;
    img.hidden = !pendingLogo;
    if (pendingLogo) img.src = svgToDataUrl(pendingLogo.text); else img.removeAttribute('src');
    $('settings-logo-file-name').textContent = pendingLogo ? pendingLogo.name : ' ';
    $('settings-logo-add').disabled = !pendingLogo;
}

async function chooseLogo(input) {
    const chosen = await readChosen(input);
    if (!chosen) return;
    const problem = svgProblem(chosen.text, limitesDeItem().logoBytes);
    if (problem) {
        pendingLogo = null;
        message('settings-logo-msg', 'Não foi possível usar o arquivo: ' + problem, true);
    } else {
        pendingLogo = chosen;
        message('settings-logo-msg', editingId.logos
            ? 'Logotipo carregado. Clique em Atualizar para atualizar o logotipo.'
            : 'Logotipo carregado. Clique em Adicionar para incluí-lo na lista.');
    }
    showPendingLogo();
}

async function addLogo() {
    if (!pendingLogo) return;
    const name = $('settings-logo-name').value.trim() || pendingLogo.name.replace(/\.svg$/i, '');
    const current = editingItem('logos');
    try {
        await persist('logos', current, { name, svg: pendingLogo.text });
        if (current) { finish('logos', current); message('settings-logo-msg', 'Logotipo "' + name + '" atualizado.'); }
        else { clearLogo(); message('settings-logo-msg', 'Logotipo "' + name + '" adicionado. Ele aparece no fim da galeria de logotipos, marcado com *.'); }
    } catch (err) { message('settings-logo-msg', falhou(current, err), true); }
}

/** Abre um logotipo do usuário no formulário: o SVG dele fica como o arquivo carregado */
function fillLogo(logo) {
    pendingLogo = { name: logo.name + '.svg', text: logo.svg };
    $('settings-logo-name').value = logo.name;
    showPendingLogo();
}

function clearLogo() {
    pendingLogo = null;
    $('settings-logo-name').value = '';
    showPendingLogo();
}

// ---------------------------------------------------------------- mapas base

function fillProvider(p) {
    $('settings-provider-name').value = p.name;
    $('settings-provider-url').value = p.url;
    $('settings-provider-credit').value = p.credit;
}

function clearProvider() { ['name', 'url', 'credit'].forEach(f => { $('settings-provider-' + f).value = ''; }); }

async function addProvider() {
    const name = $('settings-provider-name').value.trim();
    const parsed = parseTileTemplate($('settings-provider-url').value);
    if (!name) { message('settings-provider-msg', 'Informe um nome para o mapa base.', true); $('settings-provider-name').focus(); return; }
    if (!parsed.ok) { message('settings-provider-msg', parsed.error, true); return; }
    const current = editingItem('providers'), editando = current || oficialAberto('providers');
    try {
        await persist('providers', current, { name, url: parsed.template, credit: $('settings-provider-credit').value });
        if (editando) finish('providers', current); else clearProvider();
        const done = editando ? 'atualizado' : 'adicionado';
        message('settings-provider-msg', 'Mapa base "' + name + '" ' + done + '. ' + config.textos.destinoMapaBase);
    } catch (err) { message('settings-provider-msg', falhou(current, err), true); }
}

// ---------------------------------------------------------------- equipe e cargos

/** Adiciona um responsável ou um cargo, a partir do campo de texto correspondente */
async function addTeamItem(kind, inputId, what) {
    const msgId = 'settings-' + kind + '-msg', input = $(inputId);
    const name = kind === 'roles' ? cleanRole(input.value) : input.value.trim();
    const uma = (t) => t.replace(/\n/g, ' / ');
    if (!name) { message(msgId, 'Informe o ' + what + '.', true); input.focus(); return; }
    const current = editingItem(kind), oficial = oficialAberto(kind), alvo = (current && current.substitui) || (oficial && oficial.id);
    if (kind === 'roles' && defaultRoleList().some(r => r !== alvo && r.toLowerCase() === name.toLowerCase())) { message(msgId, '"' + uma(name) + '" já vem cadastrado como cargo.', true); return; }
    try {
        await persist(kind, current, { name });
        if (current || oficial) finish(kind, current);
        input.value = '';
        input.focus();
        message(msgId, '"' + uma(name) + '" ' + (current || oficial ? 'atualizado.' : 'adicionado. Ele aparece como sugestão em ' + config.textos.secaoResponsavel + '.'));
    } catch (err) { message(msgId, falhou(current, err), true); }
}

const fillText = (inputId) => (item) => { $(inputId).value = item.name; $(inputId).focus(); };
const clearText = (inputId) => () => { $(inputId).value = ''; };

// ---------------------------------------------------------------- timbres

function fillTimbre(timbre) {
    $('settings-timbre-name').value = timbre.name;
    $('settings-timbre-text').value = timbre.text;
    $('settings-timbre-name').focus();
}

function clearTimbre() {
    $('settings-timbre-name').value = '';
    $('settings-timbre-text').value = '';
}

/** Adiciona um timbre: o nome (uma linha, mostrado nas listas) e o texto (até 4 linhas) */
async function addTimbre() {
    const nameInput = $('settings-timbre-name'), textInput = $('settings-timbre-text');
    const name = cleanTimbreName(nameInput.value), text = cleanTimbre(textInput.value);
    if (!name) { message('settings-timbres-msg', 'Informe o nome do timbre.', true); nameInput.focus(); return; }
    if (!text) { message('settings-timbres-msg', 'Informe o texto do timbre.', true); textInput.focus(); return; }
    const current = editingItem('timbres'), oficial = oficialAberto('timbres'), alvo = (current && current.substitui) || (oficial && oficial.id);
    const outros = defaultTimbreList().filter(t => t.name !== alvo);
    if (outros.some(t => t.name.toLowerCase() === name.toLowerCase())) { message('settings-timbres-msg', '"' + name + '" já vem cadastrado como nome de timbre.', true); nameInput.focus(); return; }
    if (outros.some(t => t.text.toLowerCase() === text.toLowerCase())) { message('settings-timbres-msg', 'Esse texto já vem cadastrado como timbre.', true); textInput.focus(); return; }
    try {
        await persist('timbres', current, { name, text });
        if (current || oficial) finish('timbres', current);
        clearTimbre();
        nameInput.focus();
        message('settings-timbres-msg', 'Timbre "' + name + '" ' + (current || oficial ? 'atualizado.' : 'adicionado. Ele aparece como sugestão em ' + config.textos.secaoCabecalho + '.'));
    } catch (err) { message('settings-timbres-msg', falhou(current, err), true); }
}

/** Como cada tipo aparece nas mensagens e onde ficam os botões, a mensagem, o preenchimento e a limpeza do formulário */
const form = (label, p, fill, clear) => ({ label, msg: `settings-${p}-msg`, button: `settings-${p}-add`, cancel: `settings-${p}-cancel`, fill, clear });
/** Registra os formulários comuns em `FORMS` (chamado por initUserSettings, depois que o app registrou as portas) */
export function registrarComuns() {
    registrar({ forms: {
        themes: form('tema', 'theme', () => {}, () => {}),
        logos: form('logotipo', 'logo', fillLogo, clearLogo),
        providers: form('mapa base', 'provider', fillProvider, clearProvider),
        people: form('responsável', 'people', fillText('settings-person-name'), clearText('settings-person-name')),
        roles: form('cargo', 'roles', fillText('settings-role-name'), clearText('settings-role-name')),
        timbres: { ...form('timbre', 'timbres', fillTimbre, clearTimbre), nomeFixo: 'settings-timbre-name' },
    }, oficiais: {
        // itens do aplicativo que se editam (a versão do usuário os substitui): a edição aberta de um deles não se perde ao redesenhar
        providers: (id) => config.provedores.oficiais().some(p => p.id === id),
        roles: (id) => defaultRoleList().includes(id),
        timbres: (id) => defaultTimbreList().some(t => t.name === id),
    } });
}

/** Liga os botões e campos dos formulários comuns (o Cancelar de cada tipo é ligado em dialogo.js) */
export function iniciarComuns() {
    $('settings-theme-import').addEventListener('change', (e) => importTheme(e.target));
    $('settings-theme-export').addEventListener('click', exportTheme);
    $('settings-logo-file').addEventListener('change', (e) => chooseLogo(e.target));
    $('settings-logo-add').addEventListener('click', addLogo);
    $('settings-provider-add').addEventListener('click', addProvider);
    $('settings-people-add').addEventListener('click', () => addTeamItem('people', 'settings-person-name', 'nome do responsável'));
    $('settings-roles-add').addEventListener('click', () => addTeamItem('roles', 'settings-role-name', 'cargo'));
    $('settings-timbres-add').addEventListener('click', addTimbre);
    $('settings-timbre-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('settings-timbre-text').focus(); } });   // o nome tem uma linha só
    [['settings-person-name', 'settings-people-add'], ['settings-role-name', 'settings-roles-add'], ['settings-timbre-text', 'settings-timbres-add']].forEach(([field, button]) => {
        $(field).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $(button).click(); } });   // Shift+Enter: outra linha
    });
}

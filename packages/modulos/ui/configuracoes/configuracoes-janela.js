import { initEditorTemas } from '../../editores/temas/editor-temas.js';
import { iniciarJanela } from '../../editores/configuracoes/janela.js';
import { bus } from '#nucleo/util/bus.js';
import { addItem, isPersistent, modeloTema, officialThemes, previaTema, updateItem, userCatalog } from '#nucleo/util/portas.js';
import { $, ABRE_EDITOR, FORMS, KINDS, config, edicao, editingId, hooks, message, registrar, stopEditing, ui } from './base.js';
import { iniciarComuns, registrarComuns } from './comuns.js';
import { renderComuns, restaurarOficial } from './configuracoes-lista.js';

/**
 * Janela de Configurações (<dialog>, como a Ajuda e a Galeria), comum aos dois aplicativos: o usuário guarda temas, logotipos,
 * mapas base, equipe, cargos e timbres (e o que mais o aplicativo oferecer), que passam a aparecer nas listas do aplicativo. As abas
 * e seus campos vêm da descrição do aplicativo (js/ui/configuracoes/configuracoes-abas.js, montada por editores/configuracoes/montar.js).
 * Os dados ficam no armazenamento do navegador (porta `itensUsuario`, do app). Os itens de itens/ aparecem em cada lista
 * com cadeado e sem opção de remover; o contador soma os do aplicativo e os do usuário.
 *
 * Edição: o lápis de um item do usuário leva os dados dele ao formulário (o botão vira "Atualizar" e aparece "Cancelar").
 * Nas listas que usam `fixosEditaveis`, o lápis também abre um item do aplicativo: gravar cria a versão do usuário, que o
 * substitui na interface, e "Restaurar padrão" (ou a seta na lista) a apaga.
 * Fechar a janela cancela as edições abertas.
 *
 * Atalhos: um link com `data-config="<aba>"` em qualquer ponto da página (textos ao fim dos cartões, galeria vazia) abre a
 * janela nessa aba; se estiver dentro de outra janela (<dialog>), ela é fechada antes.
 *
 * Arquivos: base.js (registros e estado de edição), comuns.js (formulários das abas comuns), configuracoes-lista.js (as listas) e este.
 * O que só um aplicativo tem entra pela opção `extras` de `initUserSettings`.
 */

let janela;

/** Abre a janela em uma aba */
export function openSettings(tab) { janela.abrir(tab); }

/**
 * @param {object} o
 * @param {string[]} o.abas              ids das abas, na ordem (os mesmos de configuracoes-abas.js)
 * @param {object} o.textos              { secaoTemas, secaoResponsavel, secaoCabecalho, destinoMapaBase }: onde o item aparece, nas mensagens
 * @param {object} o.padroes             quais listas têm a estrela de item padrão: { logos, themes, providers, timbres }
 * @param {object} o.provedores          { oficiais: () => [{ id, name, url }], padrao: () => id } dos mapas base do aplicativo
 * @param {object} [o.extras]            abas só deste aplicativo: { forms, abreEditor, oficiais, especiais, listas(), iniciar(), sincronizar() }
 */
export function initUserSettings({ abas, textos, padroes = {}, provedores, extras = {} }) {
    Object.assign(config.textos, textos);
    config.padroes = padroes;
    if (provedores) config.provedores = provedores;
    registrarComuns();
    registrar(extras);
    ui.renderAll = renderAll;

    function renderAll() {
        edicao.limparRemovidos();
        renderComuns();
        if (extras.listas) extras.listas();
        $('settings-theme-export').disabled = !editingId.themes;
        $('settings-persist-note').hidden = isPersistent();
        edicao.sincronizarBotoes({ semTexto: ABRE_EDITOR });
        if (extras.sincronizar) extras.sincronizar();
    }

    janela = iniciarJanela({
        dialogo: 'settings-dialog', abrir: 'settings-btn', fechar: 'settings-close', abas, abaInicial: abas[0],
        aoAbrir: () => { edicao.cancelarTodas(); renderAll(); },
        aoFechar: edicao.cancelarTodas,   // fechar a janela cancela as edições abertas
    });
    KINDS.forEach(kind => {
        $(FORMS[kind].cancel).addEventListener('click', () => stopEditing(kind));
        const restaurar = document.getElementById(FORMS[kind].cancel.replace(/-cancel$/, '-restaurar'));
        if (restaurar) restaurar.addEventListener('click', () => restaurarOficial(kind, edicao.item(kind)));
    });
    iniciarComuns();
    document.addEventListener('click', (e) => {
        const link = e.target.closest('[data-config]');
        if (!link || !abas.includes(link.dataset.config)) return;
        e.preventDefault();
        const dentro = link.closest('dialog');
        if (dentro) dentro.close();
        janela.abrir(link.dataset.config);
    });

    // editor de temas (js/editores/temas): não conhece o catálogo do usuário; recebe os ids, as bases e como gravar
    hooks.editorTemas = initEditorTemas({
        modelo: modeloTema(), previa: previaTema(),
        ids: () => [...officialThemes().map(t => t.id), ...userCatalog().themes.map(t => t.id)],
        bases: () => [...officialThemes().map(t => ({ id: t.id, name: t.name })), ...userCatalog().themes.map(t => ({ id: t.id, name: t.name + ' *' }))],
        salvar: async (tema, idAtual) => {
            const item = idAtual ? await updateItem('themes', idAtual, tema) : await addItem('themes', tema);
            const salvo = item || tema;
            editingId.themes = salvo.id;
            renderAll();
            message('settings-theme-msg', 'Tema "' + salvo.name + '" ' + (idAtual ? 'atualizado.' : 'criado: ele já está em ' + config.textos.secaoTemas + ', marcado com *.'));
            return salvo;
        }
    });
    $('settings-theme-add').addEventListener('click', () => hooks.editorTemas.abrir(null));
    if (extras.iniciar) extras.iniciar();
    bus.on('padroes-change', renderAll);
    bus.on('user-catalog-change', renderAll);
    renderAll();
}

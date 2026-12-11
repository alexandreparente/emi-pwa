import { addItem, officialThemes, tiposDeItem, updateItem, userCatalog } from '#nucleo/util/portas.js';
import { criarEdicao } from '../../editores/configuracoes/configuracoes-edicao.js';
export { mensagem as message, lerEscolhido as readChosen, umaLinha as oneLine } from '../../editores/configuracoes/apoio.js';
export { byId as $ } from '#interface/componentes/dom.js';

/**
 * Estado comum da janela de Configurações (js/ui/configuracoes/): os registros que as abas preenchem e o estado de edição.
 * As abas comuns (temas, logotipos, mapas base, equipe, cargos e timbres) estão em comuns.js; as que só um aplicativo tem
 * entram por `registrar` (ver configuracoes-janela.js, opção `extras`).
 */

/** Textos que mudam de um aplicativo para o outro (entregues por initUserSettings) */
export const config = { textos: { secaoTemas: '', secaoResponsavel: '', secaoCabecalho: '', destinoMapaBase: '' }, padroes: {}, provedores: { oficiais: () => [], padrao: () => null } };

/** Ações do aplicativo: o editor de temas é criado em configuracoes-janela.js; os extras acrescentam as suas */
export const hooks = { editorTemas: { abrir: () => {} } };
/** Formulários por tipo (preenchido pelas abas) e a lista dos tipos que têm formulário */
export const FORMS = {};
export const KINDS = [];
/** Redesenho das listas (definido em configuracoes-janela.js; os formulários o chamam sem importar o diálogo) */
export const ui = { renderAll: () => {} };
/** Tipos cujo clique em um item o seleciona (para exportar) e cujo lápis abre um editor próprio, em vez do formulário da aba */
export const ABRE_EDITOR = ['themes'];
/** Por tipo: (id) => o id é de um item que já vem com o aplicativo */
const oficiais = { themes: (id) => officialThemes().some(t => t.id === id) };
export const ehOficial = (kind, id) => !!(oficiais[kind] && oficiais[kind](id));

const especiais = {
    themes: { mensagem: (t) => 'Tema "' + t.name + '" selecionado: use Exportar para gravar o arquivo CSS.', abrir: (t) => hooks.editorTemas.abrir(t) },
};

/** Estado de edição (qual item de cada lista está aberto): ver editores/configuracoes/configuracoes-edicao.js */
export const edicao = criarEdicao({
    formularios: FORMS,
    listar: (kind) => userCatalog()[kind],
    redesenhar: () => ui.renderAll(),
    gravar: { addItem, updateItem },
    ehFixo: ehOficial,
    especiais,
});
export const editingId = edicao.id;
export const editingItem = edicao.item;
export const stopEditing = edicao.parar;
export const persist = edicao.persistir;
export const finish = edicao.concluir;
export const oficialAberto = edicao.oficialAberto;

/**
 * Acrescenta tipos ao registro: `forms` (formulários por tipo), `abreEditor` (tipos com editor próprio), `oficiais`
 * ({ tipo: (id) => bool }) e `especiais` ({ tipo: { mensagem(item), abrir(item) } }).
 */
export function registrar({ forms = {}, abreEditor = [], oficiais: o = {}, especiais: e = {} }) {
    Object.assign(FORMS, forms);
    ABRE_EDITOR.push(...abreEditor);
    Object.assign(oficiais, o);
    Object.assign(especiais, e);
    tiposDeItem().filter(k => FORMS[k] && !KINDS.includes(k)).forEach(k => KINDS.push(k));
}

import { LOGOS, listaLogos, logoUrl } from '#plataforma/catalogos/logotipos.js';
import { defaultRoleList } from '../../equipe/team.js';
import { defaultTimbreList } from '../../equipe/timbre.js';
import { parseTileTemplate } from '#nucleo/util/mapa-xyz.js';
import { alternarOculto, alternarPadrao, arranjar, ehOculto, ehPadrao, moverItem, officialThemes, removeItem, temaPadraoOficial, userCatalog } from '#nucleo/util/portas.js';
import { impressao, mesclarOficiais, proprios } from '#nucleo/util/substituicoes.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { desenharLista } from '../../editores/configuracoes/item-lista.js';
import { $, ABRE_EDITOR, FORMS, config, edicao, editingId, ehOficial, message, oneLine, stopEditing, ui } from './base.js';

/**
 * Listas da janela de Configurações: o que entra em cada lista (itens do aplicativo, com cadeado, e do usuário), a estrela de item
 * padrão e o arranjo (ordem com subir e descer, para todos os itens; olho para ocultar os do aplicativo). Clicar num item o mostra
 * no formulário, inativo (edicao.visualizar*); o lápis abre a edição. O item de lista em si é de js/editores/configuracoes/item-lista.js. As listas comuns saem de `renderComuns`; as que só
 * um aplicativo tem entram por `listasExtras` (configuracoes-janela.js, opção `extras`) e usam `renderList`.
 */

/** Configuração da estrela de um tipo de lista: `tipo` (chave dos padrões), `multi`, `oficiais` (chaves padrão do aplicativo), `chaves` (dos itens fixos, na ordem) e `chave` (do item do usuário) */
function estrelaDe(cfg, chave) {
    if (!cfg || chave == null || chave === '') return undefined;
    return { ligado: ehPadrao(cfg.tipo, chave, cfg.oficiais), alternar: () => alternarPadrao(cfg.tipo, chave, cfg.oficiais, cfg.multi).catch(err => showToast('Não foi possível salvar o padrão: ' + err.message, 4000, 'erro')) };
}

/** Item fixo (do aplicativo) de um tipo com editor próprio: dá para selecioná-lo e exportá-lo */
function selecaoFixa(kind, chave) {
    if (!ABRE_EDITOR.includes(kind) || !chave) return undefined;
    return { selecionado: editingId[kind] === chave, aoSelecionar: () => marcarItem(kind, chave) };
}

/** Seleciona (sem abrir o editor): habilita o botão Exportar */
export function marcarItem(kind, id) {
    editingId[kind] = id;
    const nome = FORMS[kind].label;
    message(FORMS[kind].msg, nome[0].toUpperCase() + nome.slice(1) + ' selecionado: use Exportar ' + nome + ' para gravar o arquivo' + (kind === 'themes' ? ' CSS' : '') + '. O lápis abre o editor' + (ehOficial(kind, id) ? ' (itens do aplicativo não podem ser editados).' : '.'), 'info');
    ui.renderAll();
}

/**
 * Restaura o item do aplicativo: depois de confirmar, apaga a cópia do usuário que o substitui (nucleo/util/substituicoes.js).
 * Se a cópia estava aberta no formulário, a edição termina.
 */
export async function restaurarOficial(kind, copia) {
    if (!copia || !copia.substitui) return;
    if (!confirm('Restaurar "' + oneLine(copia.name) + '" como vem no aplicativo? A sua versão será apagada.')) return;
    try {
        if (editingId[kind] === copia.id) stopEditing(kind);
        await removeItem(kind, copia.id);
        showToast('"' + oneLine(copia.name) + '" voltou ao padrão do aplicativo.', 2800, 'sucesso');
    } catch (err) { showToast('Não foi possível restaurar: ' + err.message, 4000, 'erro'); }
}

/**
 * Itens fixos de uma lista cujos itens do aplicativo se editam (a junção vem de `mesclarOficiais`): cada um com o lápis
 * (abre a cópia do usuário ou o original no formulário), o destaque quando aberto e, se substituído, a seta de restaurar.
 * @param {string} kind
 * @param {{ item, oficial, copia, desatualizada }[]} mescla
 * @param {{ rotulo: (item) => string, dica?: (item) => string, paraFormulario: (oficial) => object, id?: (oficial) => string, icone?: (item) => string }} o
 *   `id`: o id do oficial (o mesmo dado a `mesclarOficiais`; por padrão `oficial.id`)
 */
export function fixosEditaveis(kind, mescla, { rotulo, dica, paraFormulario, id = (o) => o.id, icone }) {
    return mescla.map(({ item, oficial, copia, desatualizada }) => ({
        label: rotulo(item), tip: dica && dica(item), icon: icone && icone(item),
        selecionado: editingId[kind] === (copia ? copia.id : id(oficial)),
        aoVer: () => copia ? edicao.visualizar(kind, copia.id) : edicao.visualizarOficial(kind, id(oficial), paraFormulario(oficial), impressao(oficial)),
        aoEditar: () => copia ? edicao.selecionar(kind, copia.id) : edicao.selecionarOficial(kind, id(oficial), paraFormulario(oficial), impressao(oficial)),
        editado: copia ? { desatualizado: desatualizada, aoRestaurar: () => restaurarOficial(kind, copia) } : null,
    }));
}

/** O nome da lista (ex.: "Logotipos") é o do contador na descrição das abas (configuracoes-abas.js): "Logotipos (0)" */
const rotuloDe = (countId) => $(countId).textContent.replace(/\s*\(\d+\)$/, '');

/**
 * Uma lista da janela: `fixed` (itens que já vêm com o aplicativo: texto ou objeto de `fixosEditaveis`) e `items` (do usuário).
 *   padrao   { tipo, multi, oficiais, chaves, chave }: estrela de item padrão (`chaves`: as dos fixos, na ordem; `chave`: a do item do usuário)
 *   arranjo  { tipo, chaves }: ordem (subir e descer) e olho nos fixos (`chaves`: as dos fixos, na ordem; a do item do usuário é o id),
 *            as mesmas de `entradasEfetivas` (nucleo/util/substituicoes.js), que as listas do aplicativo usam
 *   verFixo  (i) => item | Promise<item>: o fixo i no formato do formulário, para mostrá-lo inativo (itens do aplicativo que não se editam)
 */
export function renderList({ listId, countId, fixed = [], items, empty, kind, label, tip, removeTitle, icon, padrao, arranjo, verFixo }) {
    const chaveFixa = (i) => (arranjo || padrao) && (arranjo || padrao).chaves[i];
    const abreEditor = ABRE_EDITOR.includes(kind);
    const fixos = fixed.map((f, i) => {
        const chave = chaveFixa(i);
        if (typeof f === 'string') {
            const sel = selecaoFixa(kind, chave) || (verFixo && chave != null ? { selecionado: editingId[kind] === chave, aoSelecionar: async () => edicao.visualizarFixo(kind, chave, await verFixo(i)) } : undefined);
            return { chave, fixo: true, op: { texto: f, selecao: sel, estrela: estrelaDe(padrao, chave) } };
        }
        return { chave, fixo: true, op: { texto: f.label, dica: f.tip, icone: f.icon, estrela: estrelaDe(padrao, chave), aoEditar: f.aoEditar, editado: f.editado, selecao: f.aoEditar ? { selecionado: !!f.selecionado, aoSelecionar: f.aoVer } : undefined } };
    });
    const doUsuario = items.map(item => ({
        chave: item.id, fixo: false,
        op: {
            texto: label(item), dica: tip && tip(item), icone: icon && icon(item), tituloRemover: removeTitle,
            aoRemover: async () => {
                try { await removeItem(kind, item.id); showToast('"' + oneLine(item.name) + '" removido.', 2800, 'sucesso'); }
                catch (err) { showToast('Não foi possível remover: ' + err.message, 4000, 'erro'); }
            },
            selecao: { selecionado: editingId[kind] === item.id, aoSelecionar: abreEditor ? () => marcarItem(kind, item.id) : () => edicao.visualizar(kind, item.id) },
            aoEditar: () => edicao.selecionar(kind, item.id),
            estrela: estrelaDe(padrao, padrao && padrao.chave(item)),
        },
    }));
    let linhas = [...fixos, ...doUsuario];
    if (arranjo) {
        linhas = arranjar(arranjo.tipo, linhas, l => l.chave, { comOcultos: true });
        const chaves = linhas.map(l => l.chave);
        const falha = (err) => showToast('Não foi possível salvar: ' + err.message, 4000, 'erro');
        linhas.forEach((l, i) => {
            l.op.mover = {
                subir: i > 0 ? () => moverItem(arranjo.tipo, chaves, l.chave, -1).catch(falha) : null,
                descer: i < linhas.length - 1 ? () => moverItem(arranjo.tipo, chaves, l.chave, 1).catch(falha) : null,
            };
            if (l.fixo && l.chave != null) l.op.oculto = { ligado: ehOculto(arranjo.tipo, l.chave), alternar: () => alternarOculto(arranjo.tipo, l.chave).catch(falha) };
        });
    }
    desenharLista({ lista: listId, contador: countId, rotulo: rotuloDe(countId), vazio: empty, fixos: linhas.map(l => l.op) });
}

const hostDe = (p) => { const parsed = parseTileTemplate(p.url); return p.name + ' — ' + (parsed.ok ? parsed.host : p.url); };
const umaLinha = (t) => t.replace(/\n/g, ' / ');

/** Texto de um SVG do aplicativo, para mostrá-lo no formulário */
export async function svgDe(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.text();
}

/** Refaz as listas comuns; `config.padroes` diz em quais há estrela de item padrão */
export function renderComuns() {
    const c = userCatalog(), pd = config.padroes, prov = config.provedores;
    renderList({
        listId: 'settings-logo-list', countId: 'settings-logo-count', kind: 'logos', fixed: LOGOS.map(l => l.name),
        items: c.logos, empty: 'Nenhum logotipo.', label: l => l.name, removeTitle: 'Remover logotipo',
        padrao: pd.logos && { tipo: 'logos', multi: true, oficiais: listaLogos.padrao ? [listaLogos.padrao] : [], chaves: LOGOS.map(l => l.id), chave: l => l.id },
        arranjo: { tipo: 'logos', chaves: LOGOS.map(l => l.id) },
        verFixo: async (i) => ({ name: LOGOS[i].name, svg: await svgDe(logoUrl(LOGOS[i])) }),
    });
    renderList({
        listId: 'settings-theme-list', countId: 'settings-theme-count', kind: 'themes',
        fixed: officialThemes().map(t => t.name + ' (' + t.id + ')'),
        items: c.themes, empty: 'Nenhum tema.', label: t => t.name + ' (' + t.id + ')', removeTitle: 'Remover tema',
        padrao: pd.themes && { tipo: 'themes', multi: false, oficiais: [temaPadraoOficial()], chaves: officialThemes().map(t => t.id), chave: t => t.id },
        arranjo: { tipo: 'themes', chaves: officialThemes().map(t => t.id) },
    });
    renderList({
        listId: 'settings-provider-list', countId: 'settings-provider-count', kind: 'providers',
        fixed: fixosEditaveis('providers', mesclarOficiais(prov.oficiais(), c.providers, { converter: (u, o) => ({ ...o, name: u.name, url: u.url, credit: u.credit }) }),
            { rotulo: hostDe, paraFormulario: p => ({ name: p.name, url: p.url, credit: p.credit || '' }) }),
        items: proprios(c.providers), empty: 'Nenhum mapa base.', label: hostDe, removeTitle: 'Remover mapa base',
        padrao: pd.providers && { tipo: 'providers', multi: false, oficiais: prov.padrao() ? [prov.padrao()] : [], chaves: prov.oficiais().map(p => p.id), chave: p => p.id },
        arranjo: { tipo: 'providers', chaves: prov.oficiais().map(p => p.id) },
    });
    renderList({ listId: 'settings-people-list', countId: 'settings-people-count', kind: 'people', items: c.people, empty: 'Nenhum responsável adicionado.', label: p => p.name, removeTitle: 'Remover responsável' });
    renderList({
        listId: 'settings-roles-list', countId: 'settings-roles-count', kind: 'roles',
        fixed: fixosEditaveis('roles', mesclarOficiais(defaultRoleList(), c.roles, { id: r => r, converter: u => u.name }), { id: r => r, rotulo: r => r, paraFormulario: r => ({ name: r }) }),
        items: proprios(c.roles), empty: 'Nenhum cargo.', label: r => r.name, removeTitle: 'Remover cargo',
        arranjo: { tipo: 'roles', chaves: defaultRoleList() } });
    renderList({
        listId: 'settings-timbres-list', countId: 'settings-timbres-count', kind: 'timbres',
        fixed: fixosEditaveis('timbres', mesclarOficiais(defaultTimbreList(), c.timbres, { id: t => t.name, converter: (u, o) => ({ ...o, name: u.name, text: u.text }) }),
            { id: t => t.name, rotulo: t => t.name, dica: t => umaLinha(t.text), paraFormulario: t => ({ name: t.name, text: t.text }) }),
        items: proprios(c.timbres), empty: 'Nenhum timbre.', label: t => t.name, tip: t => umaLinha(t.text), removeTitle: 'Remover timbre',
        padrao: pd.timbres && { tipo: 'timbres', multi: false, oficiais: defaultTimbreList().slice(0, 1).map(t => t.name), chaves: defaultTimbreList().map(t => t.name), chave: t => t.name },
        arranjo: { tipo: 'timbres', chaves: defaultTimbreList().map(t => t.name) },
    });
}

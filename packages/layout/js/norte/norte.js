import { listaNortes, findNorte, norteUrl } from '../catalogos/nortes.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { isSvgText, svgFromDataUrl, svgIntrinsicSize, svgTemConteudoAtivo, svgToDataUrl } from '#nucleo/util/svg.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { userCatalog } from '../persistencia/itens-usuario.js';
import { padroesDe } from '../persistencia/padroes.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Seta de norte do layout: uma só, usada por todos os blocos Norte do modelo.
 * - state.norte: a seta escolhida (galeria ou arquivo), mostrada na miniatura e no layout:
 *     { src, width, height, kind: 'gallery' | 'custom', id?, userId?, name }
 *   As setas salvas em Configurações > Setas de Norte entram no fim da galeria; escolhida, uma delas é 'custom' (o SVG vai inteiro
 *   nas definições) com `userId`, que a destaca na galeria.
 * - Ao abrir, vale a seta padrão (estrela em Configurações > Setas de Norte), do aplicativo ou do usuário.
 */
const TAMANHO_MAX = 512 * 1024;   // bytes de um SVG carregado

let onChange = () => {};

function updateNorteUI() {
    const sel = state.norte;
    const img = $('norte-preview-img');
    $('norte-preview-empty').hidden = !!sel;
    img.hidden = !sel;
    if (sel) img.src = sel.src; else img.removeAttribute('src');
    $('norte-name').textContent = sel ? sel.name : 'Nenhuma selecionada';
}

const commit = () => { updateNorteUI(); onChange(); };

/** Seta salva pelo usuário em Configurações */
const findUserNorte = (id) => userCatalog().nortes.find(n => n.id === id) || null;

/** Id da seta padrão: a da estrela, se ainda existir; senão a padrão do aplicativo */
const norteInicial = () => padroesDe('nortes', listaNortes.padrao ? [listaNortes.padrao] : []).find(id => findNorte(id) || findUserNorte(id)) || listaNortes.padrao;

/** Seta de um item da galeria: arquivo do aplicativo ou seta salva pelo usuário */
async function galleryEntry(id) {
    const user = findUserNorte(id);
    if (user) return { ...customEntry(svgToDataUrl(user.svg), user.name), userId: user.id };
    const item = findNorte(id);
    if (!item) throw new Error('seta de norte desconhecida');
    const url = norteUrl(item);
    const text = await (await fetch(url)).text();
    return { src: url, ...svgIntrinsicSize(text), kind: 'gallery', id: item.id, name: item.name };
}

function customEntry(src, name) {
    return { src, ...svgIntrinsicSize(svgFromDataUrl(src)), kind: 'custom', name: name || 'Seta carregada' };
}

export async function selectGalleryNorte(id) {
    state.norte = await galleryEntry(id);
    commit();
}

async function selectNorteFile(file) {
    if (file.size > TAMANHO_MAX) throw new Error('o arquivo passa de 512 KB');
    const text = await file.text();
    if (!isSvgText(text)) throw new Error('o arquivo não é um SVG válido');
    if (svgTemConteudoAtivo(text)) throw new Error('o SVG não pode ter scripts nem conteúdo ativo');
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (doc.querySelector('parsererror')) throw new Error('o SVG está malformado');
    state.norte = customEntry(svgToDataUrl(text), file.name);
    commit();
}

/** Descrição da seta para o arquivo de definições */
export function describeNorte(n) {
    if (!n) return null;
    return n.kind === 'gallery' ? { mode: 'gallery', id: n.id } : { mode: 'custom', src: n.src, name: n.name };
}

/** Restaura a seta a partir das definições (campo `norte`) */
export async function restoreNorte(obj) {
    const d = obj.norte;
    try {
        if (d && d.mode === 'custom' && typeof d.src === 'string' && /^data:image\/svg\+xml/.test(d.src)) state.norte = customEntry(d.src, d.name);
        else state.norte = await galleryEntry(d && d.mode === 'gallery' && d.id ? d.id : norteInicial());
    } catch (err) { showToast('Seta de norte ignorada: ' + err.message, 4000, 'aviso'); }
    updateNorteUI();
}

/** `state` é o objeto de estado do app (norte); `change` é chamado a cada alteração */
export function initNorte(change) {
    onChange = change;
    state.norte = null;
    $('norte-upload').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        try { await selectNorteFile(file); }
        catch (err) { showToast('Não foi possível usar a seta: ' + err.message, 5000, 'erro'); }
    });
    updateNorteUI();
    return galleryEntry(norteInicial()).then(entry => { state.norte = entry; commit(); })
        .catch(() => showToast('Não foi possível carregar a seta de norte padrão.', 2800, 'erro'));
}

import { listaLogos, findLogo, logoUrl } from '#plataforma/catalogos/logotipos.js';
import { findUserLogo, padroesDe } from '#nucleo/util/portas.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { isSvgText, svgFromDataUrl, svgIntrinsicSize, svgTemConteudoAtivo, svgToDataUrl } from '#nucleo/util/svg.js';
import { byId as $ } from '#interface/componentes/dom.js';

/**
 * Cartão de logotipos, comum aos dois aplicativos. Usa as portas `itensUsuario` (`findUserLogo`) e `padroes` (`padroesDe`),
 * registradas pelo app (nucleo/util/portas.js).
 *
 * O estado é do aplicativo (`estado`):
 * - estado.logoPending: logotipo escolhido (galeria ou arquivo), mostrado na miniatura, que ainda não está na lista;
 * - estado.logos: logotipos da lista, na ordem em que foram adicionados:
 *     { src, width, height, kind: 'gallery' | 'custom', id?, userId?, name, pos: 'left' | 'center' | 'right' }
 *   width/height só importam pela proporção. Lista vazia = sem logotipo.
 *
 * O que muda de um aplicativo para o outro é pedido em `opcoes` de `initLogo`:
 * - ordenar: setas para mover o logotipo na lista (a ordem escolhe o bloco do modelo que o recebe);
 * - alinhamento: o campo "Alinhamento do logotipo" (#logo-align) define o `pos` ao adicionar e aparece na lista;
 * - escala: o controle "Tamanho do Logotipo" (#logo-scale) chama `aoMudar` ao ser alterado.
 */
const POSITION_LABELS = { left: 'Esquerda', center: 'Centro', right: 'Direita' };
const POS_PADRAO = 'center';

let st = null, onChange = () => {}, opt = {};

function updateLogoUI() {
    const pending = st.logoPending;
    const img = $('logo-preview-img');
    $('logo-preview-empty').hidden = !!pending;
    img.hidden = !pending;
    if (pending) img.src = pending.src; else img.removeAttribute('src');
    $('logo-name').textContent = pending ? pending.name : 'Nenhum selecionado';
    $('logo-add-btn').disabled = !pending;

    const n = st.logos.length;
    $('logo-count-label').textContent = 'Logotipos (' + n + ')';
    $('logo-clear').disabled = n === 0;
    const list = $('logo-list');
    list.innerHTML = '';
    if (n === 0) { list.innerHTML = '<div class="queue-empty-msg">Nenhum logotipo.</div>'; return; }
    st.logos.forEach((logo, i) => list.appendChild(buildLogoItem(logo, i)));
}

/** Item da lista: nome (com o alinhamento, se for o caso), setas de ordem (se for o caso) e a opção de excluir */
function buildLogoItem(logo, i) {
    const item = document.createElement('div');
    item.className = 'br-item queue-item';
    const name = document.createElement('span');
    name.className = 'queue-item-name';
    name.textContent = (i + 1) + '. ' + logo.name + (opt.alinhamento ? ' (' + POSITION_LABELS[logo.pos] + ')' : '');
    name.title = name.textContent;
    const mk = (icon, title, fn, cls) => {
        const b = document.createElement('span');
        b.className = cls;
        b.innerHTML = iconeHtml(icon);
        b.title = title;
        b.onclick = (e) => { e.stopPropagation(); fn(); };
        return b;
    };
    const move = (to) => {
        if (to < 0 || to >= st.logos.length) return;
        const [l] = st.logos.splice(i, 1);
        st.logos.splice(to, 0, l);
        commit();
    };
    const actions = document.createElement('span');
    actions.className = 'queue-item-actions';
    if (opt.ordenar) {
        actions.appendChild(mk('chevron-up', 'Mover para cima', () => move(i - 1), 'queue-item-move'));
        actions.appendChild(mk('chevron-down', 'Mover para baixo', () => move(i + 1), 'queue-item-move'));
    }
    actions.appendChild(mk('trash-can', 'Remover logotipo', () => { st.logos.splice(i, 1); commit(); }, 'queue-item-remove'));
    item.append(name, actions);
    return item;
}

const commit = () => { updateLogoUI(); onChange(); };

/** Remove todos os logotipos da lista (a escolha na miniatura é mantida) */
export function clearLogos() { st.logos = []; commit(); }

const rasterSize = (src) => new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve({ width: im.naturalWidth || im.width, height: im.naturalHeight || im.height });
    im.onerror = () => reject(new Error('arquivo de imagem inválido'));
    im.src = src;
});

/** Logotipo de um item da galeria (arquivo do aplicativo ou logotipo salvo pelo usuário, que entra como carregado) */
async function galleryEntry(id) {
    const mine = findUserLogo(id);
    if (mine) return { src: svgToDataUrl(mine.svg), ...svgIntrinsicSize(mine.svg), kind: 'custom', userId: mine.id, name: mine.name };
    const item = findLogo(id);
    if (!item) throw new Error('logotipo desconhecido');
    const url = logoUrl(item);
    const text = await (await fetch(url)).text();
    return { src: url, ...svgIntrinsicSize(text), kind: 'gallery', id: item.id, name: item.name };
}

async function customEntry(src, name) {
    const size = src.startsWith('data:image/svg+xml') ? svgIntrinsicSize(svgFromDataUrl(src)) : await rasterSize(src);
    return { src, ...size, kind: 'custom', name: name || 'Logotipo carregado' };
}

/** Escolhe um logotipo da galeria (aparece na miniatura; entra na lista ao clicar em adicionar) */
export async function selectGalleryLogo(id) {
    st.logoPending = await galleryEntry(id);
    updateLogoUI();
}

/** Escolhe um arquivo de logotipo (PNG, JPG ou SVG) */
async function selectLogoFile(file) {
    let src;
    if (/\.svg$/i.test(file.name) || file.type === 'image/svg+xml') {
        const text = await file.text();
        if (!isSvgText(text)) throw new Error('o arquivo não é um SVG válido');
        if (svgTemConteudoAtivo(text)) throw new Error('o SVG não pode ter scripts nem conteúdo ativo');
        src = svgToDataUrl(text);
    } else {
        src = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('não foi possível ler o arquivo'));
            reader.readAsDataURL(file);
        });
    }
    st.logoPending = await customEntry(src, file.name);
    updateLogoUI();
}

/** Acrescenta o logotipo escolhido à lista (no alinhamento selecionado, se houver o campo); não repete o mesmo */
function addPendingLogo() {
    const p = st.logoPending;
    if (!p) return false;
    const pos = opt.alinhamento ? $('logo-align').value : POS_PADRAO;
    const same = (l) => l.kind === p.kind && (p.kind === 'gallery' ? l.id === p.id : l.src === p.src) && (!opt.alinhamento || l.pos === pos);
    if (st.logos.some(same)) {
        showToast('Este logotipo já está na lista' + (opt.alinhamento ? ' com esse alinhamento.' : '.'), 2800, 'aviso');
        return false;
    }
    st.logos.push({ ...p, pos });
    commit();
    return true;
}

/** Descrição dos logotipos para o arquivo de definições */
export function describeLogos(logos) {
    return logos.map(l => (l.kind === 'gallery'
        ? { mode: 'gallery', id: l.id, pos: l.pos }
        : { mode: 'custom', src: l.src, name: l.name, pos: l.pos }));
}

/** Restaura os logotipos a partir das definições (lista `logos`) */
export async function restoreLogos(obj) {
    const descs = Array.isArray(obj.logos) ? obj.logos : [];
    const out = [];
    for (const d of descs) {
        try {
            if (d.mode === 'custom' && typeof d.src === 'string' && /^data:image\//.test(d.src)) out.push({ ...(await customEntry(d.src, d.name)), pos: d.pos });
            else out.push({ ...(await galleryEntry(d.mode === 'gallery' && d.id ? d.id : listaLogos.padrao)), pos: d.pos });
        } catch (err) { showToast('Logotipo ignorado: ' + err.message, 4000, 'aviso'); }
    }
    st.logos = out.map(l => ({ ...l, pos: POSITION_LABELS[l.pos] ? l.pos : POS_PADRAO }));
    if (!st.logoPending && st.logos.length) st.logoPending = st.logos[0];
    updateLogoUI();
}

/** `estado` é o objeto de estado do app (logos, logoPending); `aoMudar` é chamado a cada alteração; `opcoes`: ver acima */
export function initLogo(estado, aoMudar, opcoes = {}) {
    st = estado; onChange = aoMudar; opt = opcoes;
    st.logos = st.logos || []; st.logoPending = null;
    $('logo-upload').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
            await selectLogoFile(file);
            showToast('Logotipo selecionado. ' + (opt.alinhamento ? 'Escolha o alinhamento e clique' : 'Clique') + ' em "Adicionar logomarca".', 4500);
        } catch (err) { showToast('Não foi possível usar o logotipo: ' + err.message, 5000, 'erro'); }
        e.target.value = '';
    });
    if (opt.escala) {
        // tamanho comum a todos os logotipos (o evento input também vem ao restaurar as definições)
        const escala = $('logo-scale'), valor = $('logo-scale-val');
        escala.addEventListener('input', () => { valor.textContent = escala.value + '%'; onChange(); });
        valor.textContent = escala.value + '%';
    }
    $('logo-add-btn').addEventListener('click', addPendingLogo);
    $('logo-clear').addEventListener('click', clearLogos);
    updateLogoUI();
    // os logotipos padrão (estrela em Configurações; sem escolha do usuário, o do aplicativo) já entram na lista, na ordem
    const ids = padroesDe('logos', listaLogos.padrao ? [listaLogos.padrao] : []).filter(id => findLogo(id) || findUserLogo(id));
    return Promise.all(ids.map(galleryEntry)).then(entradas => {
        st.logoPending = entradas[0] || null;
        st.logos = entradas.map(e => ({ ...e, pos: POS_PADRAO }));
        commit();
    }).catch(() => showToast('Não foi possível carregar o logotipo padrão.', 2800, 'erro'));
}

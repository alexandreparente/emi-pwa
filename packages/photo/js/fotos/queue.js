import { clearQueueBtn, filesUpload, folderUpload, queueCountLabel, queueList } from '../ui/elementos.js';
import { collectDropped } from './dropzone.js';
import { prepararAndroid } from './android.js';
import { lerZip, ehZip } from '../nucleo/fotos/fotos-zip.js';
import { resetInfoPanel, showPhotoInfo } from './info.js';
import { applySavedOrder, compareFiles, fileKey, reorder, textoDaLinha } from '../nucleo/fotos/order.js';
import { bus, requestRefresh, state } from '../nucleo/aplicativo-estado.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';

const nomeJpeg = (nome) => /\.jpe?g$/i.test(nome);
const isJpeg = (f) => nomeJpeg(f.name) || f.type === 'image/jpeg';

/** Reaplica a ordem salva (arquivo de definições) às fotos presentes na fila */
export function applyPendingOrder() {
    if (!state.pendingOrder || !state.batchFiles.length) return;
    const act = state.batchFiles[state.activeIndex];
    state.batchFiles = applySavedOrder(state.batchFiles, state.pendingOrder);
    state.activeIndex = Math.max(0, state.batchFiles.indexOf(act));
    state.queueManualOrder = true;
}

/** Move uma foto da lista para a posição de inserção indicada */
export function moveQueueItem(from, to) {
    const act = state.batchFiles[state.activeIndex];
    const next = reorder(state.batchFiles, from, to);
    if (next.every((f, i) => f === state.batchFiles[i])) return;
    state.batchFiles = next;
    state.activeIndex = Math.max(0, next.indexOf(act));
    state.queueManualOrder = true;
    updateQueueUI();
}

function addPhotos(list) {
    const recursive = document.getElementById('recursive-check').checked;
    const incoming = list.filter(f => {
        const rp = f.webkitRelativePath || '';
        if (rp && !recursive && rp.split('/').length > 2) return false;
        return isJpeg(f);
    });
    if (incoming.length === 0) {
        showToast('Nenhuma imagem JPEG válida encontrada.', 2800, 'aviso');
        return;
    }
    const fresh = [];
    incoming.forEach(f => {
        // Evita duplicados: mesmo caminho relativo (ou nome), tamanho e data de modificação
        const key = fileKey(f);
        if (!state.batchFiles.some(b => fileKey(b) === key) && !fresh.some(b => fileKey(b) === key)) fresh.push(f);
    });
    if (fresh.length === 0) {
        showToast('As imagens selecionadas já estão na lista.', 2800, 'aviso');
        return;
    }
    // Ordem por pasta e, dentro de cada uma, alfabética (numeração natural). Se o usuário já
    // reordenou a fila à mão, as novas fotos entram ao final, ordenadas entre si.
    const prevActive = state.batchFiles[state.activeIndex];
    fresh.sort(compareFiles);
    state.batchFiles.push(...fresh);
    if (!state.queueManualOrder) {
        state.batchFiles.sort(compareFiles);
        if (prevActive) state.activeIndex = Math.max(0, state.batchFiles.indexOf(prevActive));
    }
    updateQueueUI();
    showToast(fresh.length + ' imagem(ns) adicionada(s) à lista.', 2800, 'sucesso');
    // Sem foto selecionada (fila estava vazia): seleciona a primeira
    if (!state.activeFile || !state.batchFiles.includes(state.activeFile) || state.batchFiles.length === fresh.length) {
        state.activeIndex = 0;
        showPhotoInfo(0);
    }
}

/**
 * Ponto único de entrada de fotos (seleção, pasta ou arrastar): só imagens JPEG vão para a fila. O arquivo de
 * definições entra apenas pelo botão "Carregar definições salvas" (ui/definicoes.js).
 */
export async function handleIncomingFiles(fileList) {
    const recebidos = Array.from(fileList);
    if (!recebidos.length) return;
    // cada .zip vira as fotos de dentro, com o caminho das pastas (nucleo/fotos/fotos-zip.js)
    const all = recebidos.filter(f => !ehZip(f));
    for (const z of recebidos.filter(ehZip)) {
        showToast(`Abrindo ${z.name}…`);
        try { all.push(...await lerZip(z, nomeJpeg)); } catch (e) { showToast(`Não foi possível abrir ${z.name}: ${e.message}`, 6000, 'erro'); }
    }
    if (!all.length) { if (recebidos.every(ehZip)) showToast('Nenhuma imagem JPEG dentro do .zip.', 2800, 'aviso'); return; }
    addPhotos(all);
    if (state.pendingOrder) { applyPendingOrder(); updateQueueUI(); }
}

function removeFileFromQueue(indexToRemove) {
    const removedActive = indexToRemove === state.activeIndex;
    state.ocultas.delete(fileKey(state.batchFiles[indexToRemove]));
    state.batchFiles.splice(indexToRemove, 1);
    if (state.batchFiles.length === 0) {
        state.loadSequence++;
        state.activeFile = null;
        state.activeExif = null;
        state.activeIndex = 0;
        updateQueueUI();
        return;
    }
    // Mantém a seleção na mesma foto quando um item anterior a ela é removido
    if (indexToRemove < state.activeIndex) state.activeIndex--;
    if (state.activeIndex >= state.batchFiles.length) state.activeIndex = state.batchFiles.length - 1;
    updateQueueUI();
    if (removedActive) showPhotoInfo(state.activeIndex);
}

export function clearQueue() {
    if (state.batchFiles.length === 0) {
        showToast('A lista de imagens já está vazia.', 2800, 'aviso');
        return;
    }
    state.batchFiles = [];
    state.ocultas.clear();
    state.activeIndex = 0;
    state.loadSequence++;
    state.activeFile = null;
    state.activeExif = null;
    // Reseta os inputs de arquivo para permitir recarregar as mesmas fotos
    filesUpload.value = '';
    folderUpload.value = '';
    updateQueueUI();
    showToast('Lista de imagens limpa.', 2800, 'sucesso');
}

/** Oculta a foto (sai do relatório e fica na lista) ou volta a exibi-la (entra no relatório) */
function alternarOculta(file) {
    const k = fileKey(file);
    if (!state.ocultas.delete(k)) state.ocultas.add(k);
    updateQueueUI();
}

/** Escreve as duas linhas do texto da foto (posição, seção e número no relatório; caminho) e a dica */
function escreverLinha(nameSpan, file, idx) {
    const oculta = state.ocultas.has(fileKey(file));
    const t = textoDaLinha(file, { n: idx + 1, rotulo: state.rotulosFotos.get(fileKey(file)), oculta });
    nameSpan.firstChild.textContent = t.titulo;
    nameSpan.lastChild.textContent = t.detalhe;
    nameSpan.title = t.titulo + '\n' + t.detalhe + (oculta ? '\nOculta: não entra no relatório' : '');
}

/** Atualiza só o texto das linhas (seção e número mudam a cada desenho do relatório), sem refazer a lista */
function atualizarTextos() {
    queueList.querySelectorAll('.queue-item-linhas').forEach((nm, idx) => {
        if (state.batchFiles[idx]) escreverLinha(nm, state.batchFiles[idx], idx);
    });
}

/** Sincroniza a lista da interface com state.batchFiles e pede o redesenho do relatório */
export function updateQueueUI() {
    const total = state.batchFiles.length;
    queueCountLabel.textContent = 'Imagens (' + total + ')';
    if (total === 0) {
        state.queueManualOrder = false;
        queueList.innerHTML = '<div class="queue-empty-msg">Nenhuma imagem carregada.<br>Arraste imagens aqui ou use os botões acima.</div>';
        resetInfoPanel();
        bus.emit('queue-change');
        requestRefresh();
        return;
    }
    queueList.innerHTML = '';
    state.batchFiles.forEach((file, idx) => queueList.appendChild(buildQueueItem(file, idx)));
    bus.emit('queue-change');
    requestRefresh();
}

function buildQueueItem(file, idx) {
    const oculta = state.ocultas.has(fileKey(file));
    const item = document.createElement('div');
    item.className = 'br-item queue-item' + (idx === state.activeIndex ? ' active selected' : '') + (oculta ? ' is-oculta' : '');
    item.draggable = true;
    const dropAfter = (e) => { const r = item.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; };
    item.addEventListener('dragstart', (e) => {
        state.queueDragIdx = idx;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(idx));
        item.classList.add('dragging');
    });
    item.addEventListener('dragend', () => {
        state.queueDragIdx = null;
        queueList.querySelectorAll('.dragging, .drop-before, .drop-after').forEach(el => el.classList.remove('dragging', 'drop-before', 'drop-after'));
    });
    item.addEventListener('dragover', (e) => {
        if (state.queueDragIdx === null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const after = dropAfter(e);
        item.classList.toggle('drop-after', after);
        item.classList.toggle('drop-before', !after);
    });
    item.addEventListener('dragleave', () => item.classList.remove('drop-before', 'drop-after'));
    item.addEventListener('drop', (e) => {
        if (state.queueDragIdx === null) return;
        e.preventDefault();
        e.stopPropagation();
        const from = state.queueDragIdx;
        state.queueDragIdx = null;
        moveQueueItem(from, idx + (dropAfter(e) ? 1 : 0));
    });
    const nameSpan = document.createElement('span');
    nameSpan.className = 'queue-item-name queue-item-linhas';
    nameSpan.append(document.createElement('span'), document.createElement('span'));
    nameSpan.firstChild.className = 'queue-item-titulo';
    nameSpan.lastChild.className = 'queue-item-detalhe';
    escreverLinha(nameSpan, file, idx);
    const actions = document.createElement('span');
    actions.className = 'queue-item-actions';
    const mkMove = (icon, title, to) => {
        const b = document.createElement('span');
        b.className = 'queue-item-move';
        b.innerHTML = iconeHtml(icon);
        b.title = title;
        b.onclick = (e) => { e.stopPropagation(); moveQueueItem(idx, to); };
        return b;
    };
    const olho = document.createElement('span');
    olho.className = 'queue-item-move queue-item-olho';
    olho.innerHTML = iconeHtml(oculta ? 'eye-slash' : 'eye');
    olho.title = oculta ? 'Exibir no relatório' : 'Ocultar do relatório';
    olho.onclick = (e) => { e.stopPropagation(); alternarOculta(file); };
    const removeSpan = document.createElement('span');
    removeSpan.className = 'queue-item-remove';
    removeSpan.innerHTML = iconeHtml('trash-can');
    removeSpan.title = 'Remover da lista';
    removeSpan.onclick = (e) => { e.stopPropagation(); removeFileFromQueue(idx); };
    actions.append(olho, mkMove('chevron-up', 'Mover para cima', idx - 1), mkMove('chevron-down', 'Mover para baixo', idx + 2), removeSpan);
    item.onclick = () => {
        if (state.activeIndex !== idx) {
            state.activeIndex = idx;
            updateQueueUI();
            showPhotoInfo(idx);
        }
    };
    item.append(nameSpan, actions);
    return item;
}

export function initQueue() {
    prepararAndroid();
    filesUpload.addEventListener('change', (e) => handleIncomingFiles(e.target.files));
    folderUpload.addEventListener('change', (e) => handleIncomingFiles(e.target.files));
    clearQueueBtn.addEventListener('click', clearQueue);
    bus.on('fotos-rotuladas', atualizarTextos);
    // Arrastar e soltar diretamente sobre a janela do aplicativo
    ['dragenter', 'dragover'].forEach(evt => {
        window.addEventListener(evt, (e) => { e.preventDefault(); e.stopPropagation(); });
    });
    window.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (state.queueDragIdx === null && e.dataTransfer) collectDropped(e.dataTransfer).then(handleIncomingFiles);
    });
}

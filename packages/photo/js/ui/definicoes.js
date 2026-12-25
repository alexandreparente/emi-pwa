import { describeLogos, restoreLogos } from '#modulos/logotipos/logo.js';
import { onMapChange } from '../mapas/controls.js';
import { criarCamada, kmlLayers, rebuildKml, renderKmlList } from '../mapas/kml.js';
import { fileKey, fotosForaDe, fotosVisiveis } from '../nucleo/fotos/order.js';
import { applyPendingOrder, updateQueueUI } from '../fotos/queue.js';
import { clearAllEdits, descEdits, mapCapEdits, titleEdits } from '../report/editable.js';
import { renderRespList } from '../report/responsibles.js';
import { requestRefresh, state } from '../nucleo/aplicativo-estado.js';
import { mergeItems, userCatalog } from '../persistencia/itens-usuario.js';
import { isDsControl } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { syncUserProviders } from '../catalogos/provedores.js';
import { syncUserThemes } from '../catalogos/temas.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { appVersion } from '#plataforma/ui/version.js';

/**
 * Arquivo de definições (.json): grava e restaura as configurações do relatório.
 *
 * O arquivo guarda o valor de todos os controles, o logotipo, os responsáveis, as camadas KML, as
 * fotos do relatório (as exibidas, na ordem da lista) e os textos editados. As fotos em si não são
 * gravadas: o arquivo é carregado depois delas, a ordem salva é reaplicada e as fotos da lista que
 * ele não cita ficam ocultas. O tema e o mapa base escolhidos, se forem itens do usuário (criados em
 * Configurações), vão junto no arquivo (`userItems`) e são acrescentados às configurações de quem abrir.
 * Os campos da janela de Configurações não fazem parte das definições.
 */

/** Itens do usuário usados pelo relatório (tema e mapa base escolhidos), para o arquivo abrir em outra máquina */
function describeUserItems(values) {
    const c = userCatalog();
    return {
        themes: c.themes.filter(t => t.id === values['report-theme']),
        providers: c.providers.filter(p => p.id === values['map-base'])
    };
}

/** Reúne o estado atual em um objeto serializável */
export function collectSettings() {
    const values = {};
    document.querySelectorAll('input, select, textarea').forEach(el => {
        // os campos dentro das listas (seção de cada camada) são gravados com o item da lista
        if (!el.id || el.type === 'file' || el.type === 'button' || isDsControl(el) || el.closest('dialog, .queue-items')) return;
        values[el.id] = el.type === 'checkbox' ? el.checked : el.value;
    });
    return {
        app: 'EMIPhoto',
        version: appVersion(),
        savedAt: new Date().toISOString(),
        controls: values,
        userItems: describeUserItems(values),
        logos: describeLogos(state.logos),
        responsibles: state.respList,
        kml: kmlLayers.map(l => ({ file: l.file, text: l.text, secao: l.secao })),
        photos: fotosVisiveis(state.batchFiles, state.ocultas).map(f => ({ key: fileKey(f), path: f.webkitRelativePath || f.name })),
        manualOrder: state.queueManualOrder,
        descEdits: Object.fromEntries(descEdits),
        titleEdits: Object.fromEntries(titleEdits),
        mapCapEdits: Object.fromEntries(mapCapEdits)
    };
}

/** Restaura o estado a partir de um objeto de definições */
async function applySettings(obj) {
    // antes dos controles: o tema e o mapa base do arquivo precisam existir nas listas
    let adopted = [];
    try {
        adopted = (await mergeItems(obj.userItems)).added;
    } catch (err) {
        showToast('Não foi possível guardar os itens personalizados do arquivo: ' + err.message, 'erro');
    }
    state.settingsLoading = true;
    try {
        Object.keys(obj.controls || {}).forEach(id => {
            const el = document.getElementById(id);
            if (!el || el.type === 'file' || el.type === 'button' || isDsControl(el) || el.closest('dialog')) return;
            if (el.type === 'checkbox') el.checked = !!obj.controls[id]; else el.value = obj.controls[id];
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
        });
        // as listas voltam ao padrão quando o valor salvo não está nelas
        syncUserThemes();
        syncUserProviders();
        await restoreLogos(obj);

        state.respList = (obj.responsibles || []).map(r => ({ name: String(r.name || ''), role: String(r.role || '') }));
        renderRespList();
        kmlLayers.length = 0;
        (obj.kml || []).forEach(k => {
            try { kmlLayers.push({ ...criarCamada(k.file, k.text), secao: String(k.secao || '') }); }
            catch (err) { showToast('Camada ignorada (' + k.file + '): ' + err.message, 'aviso'); }
        });
        rebuildKml();
        renderKmlList();

        clearAllEdits();
        Object.keys(obj.descEdits || {}).forEach(k => descEdits.set(k, obj.descEdits[k]));
        Object.keys(obj.titleEdits || {}).forEach(k => titleEdits.set(k, obj.titleEdits[k]));
        Object.keys(obj.mapCapEdits || {}).forEach(k => mapCapEdits.set(k, obj.mapCapEdits[k]));

        state.pendingOrder = (obj.photos || []).map(p => p.key);
        // as fotos da lista que o arquivo não cita ficam ocultas (na lista, fora do relatório)
        state.ocultas = new Set(fotosForaDe(state.batchFiles, state.pendingOrder));
        state.queueManualOrder = !!obj.manualOrder;
        applyPendingOrder();
        updateQueueUI();
    } finally {
        state.settingsLoading = false;
    }
    onMapChange();
    requestRefresh();
    const missing = state.pendingOrder.filter(k => !state.batchFiles.some(f => fileKey(f) === k)).length;
    const ocultas = state.ocultas.size ? ' ' + state.ocultas.size + ' imagem(ns) que o arquivo não cita ficaram ocultas.' : '';
    const extra = ocultas + (adopted.length ? ' Itens personalizados adicionados às suas configurações: ' + adopted.join(', ') + '.' : '');
    showToast((missing
        ? 'Definições carregadas. Carregue as ' + missing + ' foto(s) do relatório para reaplicar a ordem.'
        : 'Definições carregadas.') + extra);
}

/** Lê o arquivo de definições escolhido no botão "Carregar definições salvas" */
async function loadSettingsFile(f) {
    try {
        const obj = JSON.parse(await f.text());
        if (!obj || obj.app !== 'EMIPhoto') throw new Error('não é um arquivo de definições do EMIPhoto');
        await applySettings(obj);
    } catch (err) {
        showToast('Não foi possível usar ' + f.name + ': ' + err.message, 'erro');
    }
}

export function initSettings() {
    const entrada = document.getElementById('arq-def');
    document.getElementById('carregar').addEventListener('click', () => entrada.click());
    entrada.addEventListener('change', async (e) => {
        if (e.target.files[0]) await loadSettingsFile(e.target.files[0]);
        e.target.value = '';
    });
    document.getElementById('report-save-settings-btn').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(collectSettings(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        const d = new Date();
        a.href = URL.createObjectURL(blob);
        a.download = 'emiphoto_definicoes_' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        showToast('Arquivo de definições salvo.', 'sucesso');
    });
}

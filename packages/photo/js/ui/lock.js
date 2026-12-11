import { rpPrint } from './elementos.js';
import { bus, state } from '../nucleo/aplicativo-estado.js';

/**
 * Opções da barra lateral (cartões 2 a 8), o botão Carregar definições salvas e os do rodapé (Salvar definições e Imprimir):
 * ficam desabilitados enquanto não há fotos na fila.
 * Cada conteúdo de cartão é um <fieldset data-needs-photos>; o `disabled` do fieldset desabilita
 * todos os controles dentro dele, inclusive os criados depois (logotipos, responsáveis). Valores
 * trocados por código (arquivo de definições) continuam sendo aplicados normalmente. Com fotos,
 * quem libera o botão Imprimir é o desenho do relatório (report/render.js), depois de pronto.
 */

/** Habilita as opções quando há fotos na fila e mostra o aviso enquanto não há */
function syncLock() {
    const locked = state.batchFiles.length === 0;
    document.querySelectorAll('fieldset[data-needs-photos]').forEach(fs => { fs.disabled = locked; });
    document.getElementById('report-save-settings-btn').disabled = locked;
    document.getElementById('carregar').disabled = locked;
    if (locked) rpPrint.disabled = true;
    const note = document.getElementById('sidebar-lock-note');
    if (note) note.hidden = !locked;
}

export function initLock() {
    bus.on('queue-change', syncLock);
    syncLock();
}

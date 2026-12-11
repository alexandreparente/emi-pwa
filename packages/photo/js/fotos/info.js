import { droneModelInput, telemetryGrid, telemetryToggle, exifAltDisplay, exifAltHeadingDisplay, exifCameraDisplay, exifDateDisplay, exifGimbalPitchDisplay, exifGpsDisplay, exifHeadingSourceDisplay, exifRelAltDisplay } from '../ui/elementos.js';
import { extractCleanDroneModel, isNadir, lerMetadados } from '../nucleo/fotos/exif-reader.js';
import { requestRefresh, state } from '../nucleo/aplicativo-estado.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { formatDateTime, getCardinal } from '../nucleo/util/cor-formato.js';

/** Reseta o quadro de resumo (card 1) */
export function resetInfoPanel() {
    [exifGpsDisplay, exifAltDisplay, exifRelAltDisplay, exifAltHeadingDisplay, exifHeadingSourceDisplay,
        exifGimbalPitchDisplay, exifDateDisplay, exifCameraDisplay].forEach(el => { el.textContent = 'N/D'; });
}

/** Preenche o quadro de resumo com os metadados de uma foto */
function fillInfoPanel(exif) {
    exifGpsDisplay.textContent = (exif.latitude !== null && exif.longitude !== null)
        ? exif.latitude.toFixed(6) + ', ' + exif.longitude.toFixed(6) : exif.gpsZerado ? 'Removido pelo sistema' : 'Sem GPS';
    exifAltDisplay.textContent = (exif.altitude !== null && !isNaN(exif.altitude)) ? exif.altitude.toFixed(1) + ' m' : 'Sem Altitude';
    exifRelAltDisplay.textContent = (exif.relativeAltitude !== null && !isNaN(exif.relativeAltitude)) ? exif.relativeAltitude.toFixed(1) + ' m' : 'Sem Altitude Relativa';
    if (exif.heading !== null && !isNaN(exif.heading)) {
        exifAltHeadingDisplay.textContent = exif.heading.toFixed(1) + '° (' + getCardinal(exif.heading) + ')';
        exifHeadingSourceDisplay.textContent = exif.headingSource;
    } else {
        exifAltHeadingDisplay.textContent = 'Sem Azimute';
        exifHeadingSourceDisplay.textContent = 'Nenhum';
    }
    exifGimbalPitchDisplay.textContent = (exif.gimbalPitch !== null && !isNaN(exif.gimbalPitch))
        ? exif.gimbalPitch.toFixed(1) + '°' + (isNadir(exif) ? ' (vertical)' : ' (oblíqua)') : 'Sem dado';
    exifDateDisplay.textContent = formatDateTime(exif.dateTime, 'dmy-hms') || 'Sem Data';
    const cleanModel = extractCleanDroneModel(exif.make, exif.model);
    exifCameraDisplay.textContent = cleanModel || 'Câmera Padrão';
    if (!droneModelInput.value || droneModelInput.dataset.autofilled === 'true') {
        droneModelInput.value = cleanModel;
        droneModelInput.dataset.autofilled = 'true';
    }
}

/**
 * Seleciona uma foto da fila: lê só os metadados (sem decodificar a imagem; lidos uma vez por arquivo) e atualiza o resumo.
 * @param {number} index Índice em state.batchFiles
 */
export async function showPhotoInfo(index) {
    const file = state.batchFiles[index];
    if (!file) return;
    const seq = ++state.loadSequence;
    let exif;
    try {
        exif = await lerMetadados(file);
    } catch (e) {
        if (seq === state.loadSequence) showToast('Erro ao ler os metadados da foto selecionada.', 2800, 'erro');
        return;
    }
    if (seq !== state.loadSequence) return;   // uma seleção mais recente tornou esta obsoleta
    state.activeFile = file;
    state.activeExif = exif;
    fillInfoPanel(exif);
    requestRefresh();   // o equipamento exibido pode mudar o texto das descrições
}

/** Link do card 1 que exibe ou oculta os dados da imagem (GPS, altitude, azimute etc.); começa oculto */
export function initTelemetryToggle() {
    if (!telemetryToggle || !telemetryGrid) return;
    const apply = (show) => {
        telemetryGrid.hidden = !show;
        telemetryToggle.setAttribute('aria-expanded', String(show));
        telemetryToggle.textContent = show ? 'Ocultar dados da imagem' : 'Exibir dados da imagem';
    };
    telemetryToggle.addEventListener('click', () => apply(telemetryGrid.hidden));
    apply(false);
}

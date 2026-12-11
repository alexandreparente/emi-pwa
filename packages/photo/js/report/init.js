import { altitudeSourceSelect, dateTimeFormatSelect, droneModelInput, fileNameFormatSelect, headingFormatSelect, showAltCheck, showFileNameCheck, showDateTimeCheck, showDroneCheck, showGpsCheck, showHeadingCheck, processAlign, processScope, processText, rpFit, rpGap, rpLayout, rpNumber, rpOrient, rpPrint, rpRestart, rpSecMaps, rpSecNumbers, rpSections, rpTitles, tAlign, tScope, timbreText, titleAlign, titleScope, titleText } from '../ui/elementos.js';
import { clearAllEdits } from './editable.js';
import { scheduleReport } from './render.js';
import { bus, requestRefresh } from '../nucleo/aplicativo-estado.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';

/**
 * Liga ao redesenho do relatório os controles do card "Configurações da página", do timbre, do título,
 * dos dados do processo e do conteúdo da descrição das fotos (GPS, altitude, azimute, nome do arquivo, equipamento, data e hora)
 */
/**
 * "Agrupar fotos por subpasta" e "Reiniciar numeração das imagens" só ficam disponíveis com "Exibir títulos de seção" marcado;
 * "Numerar seções" só fica disponível com "Exibir títulos de seção" marcado
 */
function syncSectionControls() {
    rpSections.disabled = !rpTitles.checked;
    rpRestart.disabled = !rpTitles.checked;
    rpSecNumbers.disabled = !rpTitles.checked;
}

export function initReport() {
    bus.on('refresh', scheduleReport);
    rpTitles.addEventListener('change', syncSectionControls);
    syncSectionControls();
    rpGap.addEventListener('input', () => {
        document.getElementById('report-gap-val').textContent = rpGap.value + ' mm';
        requestRefresh();
    });
    timbreText.addEventListener('input', requestRefresh);
    titleText.addEventListener('input', requestRefresh);
    processText.addEventListener('input', requestRefresh);
    [rpLayout, rpOrient, rpFit, rpNumber, rpTitles, rpSections, rpSecNumbers, rpRestart, rpSecMaps, rpGap, tScope, tAlign, titleScope, titleAlign, processScope, processAlign]
        .forEach(c => c.addEventListener('change', requestRefresh));
    // Conteúdo da descrição das fotos. Texto digitado no equipamento desativa o preenchimento automático;
    // apagar o campo volta ao modo automático (modelo do EXIF de cada foto)
    droneModelInput.addEventListener('input', () => {
        droneModelInput.dataset.autofilled = droneModelInput.value.trim() === '' ? 'true' : 'false';
        requestRefresh();
    });
    [showGpsCheck, showAltCheck, showDroneCheck, showHeadingCheck, showFileNameCheck, showDateTimeCheck, altitudeSourceSelect, headingFormatSelect, fileNameFormatSelect, dateTimeFormatSelect]
        .forEach(c => c.addEventListener('change', requestRefresh));
    document.getElementById('report-text-align').addEventListener('change', requestRefresh);
    document.getElementById('report-reset-desc').addEventListener('click', () => {
        clearAllEdits();
        requestRefresh();
        showToast('Descrições restauradas.', 2800, 'sucesso');
    });
    rpPrint.addEventListener('click', () => {
        showToast('Na janela de impressão, escolha "Salvar como PDF" (A4, sem margens).', 4500);
        setTimeout(() => window.print(), 400);
    });
}

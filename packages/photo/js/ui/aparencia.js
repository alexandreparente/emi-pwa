import { reportThemeSelect } from './elementos.js';
import { requestRefresh, state } from '../nucleo/aplicativo-estado.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';

/**
 * Ligação do Card 2 (Estilo Visual e Cores): a escolha do tema. As cores, a fonte e os tamanhos de cada tema
 * ficam no CSS dele (itens/temas/ ou o arquivo .css carregado em Configurações > Temas).
 * Os controles de conteúdo da descrição estão em report/init.js e a escala do logotipo em logo/logo.js.
 * A leitura dos valores fica em report/estilo.js.
 */

/** Liga o seletor de tema */
export function initAppearance() {
    reportThemeSelect.addEventListener('input', requestRefresh);
    reportThemeSelect.addEventListener('change', () => {
        requestRefresh();
        // ao restaurar um arquivo de definições o aviso seria só ruído
        if (state.settingsLoading) return;
        const opt = reportThemeSelect.selectedOptions[0];
        showToast('Tema "' + (opt ? opt.textContent : reportThemeSelect.value) + '" selecionado.', 2800, 'sucesso');
    });
}

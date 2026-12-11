import { carregarPreferencias, salvarPreferencias } from '../persistencia/preferencias.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { requestRefresh } from '../nucleo/aplicativo-estado.js';
import { rpCompress } from './elementos.js';

/**
 * Configurações > Geral do EMIPhoto: compressão das imagens do relatório (Impressão). O valor fica no próprio select
 * (`rpCompress`, lido por report/options.js), persiste entre sessões (persistencia/preferencias.js) e não vai no arquivo de definições.
 */
export async function initGeral() {
    const p = await carregarPreferencias(m => showToast(m, 5000));
    rpCompress.value = p.compressao; refreshSelect(rpCompress);
    rpCompress.addEventListener('change', async () => {
        requestRefresh();
        try { await salvarPreferencias({ compressao: rpCompress.value }); }
        catch (err) { showToast('Não foi possível salvar a preferência (' + err.message + ').', 5000); }
    });
}

import { carregarPreferencias, salvarPreferencias } from '../persistencia/preferencias.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { requestRefresh } from '../nucleo/aplicativo-estado.js';
import { rpCompress } from './elementos.js';

/**
 * Configurações > Geral do EMIPhoto: compressão das imagens do relatório (Impressão) e Habilitar dicas (Dicas). A compressão
 * fica no próprio select (`rpCompress`, lido por report/options.js); as dicas, em `dicasLigadas()` (lido pelo tooltip em
 * main.js). As duas persistem entre sessões (persistencia/preferencias.js) e não vão no arquivo de definições.
 */
let dicas = false;

/** Configurações > Geral > Habilitar dicas (padrão desligado) */
export const dicasLigadas = () => dicas;

export async function initGeral() {
    const p = await carregarPreferencias(m => showToast(m, 5000, 'erro'));
    const caixa = document.getElementById('pref-dicas');
    rpCompress.value = p.compressao; refreshSelect(rpCompress);
    dicas = p.dicas; caixa.checked = dicas;
    const guardar = async () => {
        try { await salvarPreferencias({ compressao: rpCompress.value, dicas }); }
        catch (err) { showToast('Não foi possível salvar a preferência (' + err.message + ').', 5000, 'erro'); }
    };
    rpCompress.addEventListener('change', () => { requestRefresh(); guardar(); });
    caixa.addEventListener('change', () => { dicas = caixa.checked; guardar(); });
}

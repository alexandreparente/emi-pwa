import { atualizarPreferencias, carregarPreferencias } from '../persistencia/preferencias.js';
import { sanearMedidas } from '../nucleo/medidas-opcoes.js';
import { state } from '../nucleo/aplicativo-estado.js';
import { iniciarCalculos, iniciarUnidades } from '#modulos/ui/configuracoes/medidas-abas.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';

/**
 * Configurações > Cálculos e Unidades (as abas são as do EMIMap: #modulos/ui/configuracoes/medidas-abas.js): método e unidades das
 * medidas do layout, em state.medidas. A escolha feita nas abas fica guardada no navegador e vai no arquivo de definições.
 */
let abas = [];
let guardadas = sanearMedidas({});   // as do navegador: valem quando o arquivo de definições não traz as suas

export async function initMedidas(onChange) {
    guardadas = (await carregarPreferencias(m => showToast(m, 'erro'))).medidas;
    state.medidas = guardadas;
    const opcoes = {
        ler: () => state.medidas,
        mudar: (parte) => {
            guardadas = state.medidas = { ...state.medidas, ...parte };
            onChange();
            atualizarPreferencias({ medidas: guardadas }).catch(err => showToast('Não foi possível salvar a preferência (' + err.message + ').', 'erro'));
        },
    };
    abas = [iniciarCalculos(opcoes), iniciarUnidades(opcoes)];
}

/** Medidas de um arquivo de definições: valem no layout aberto, sem trocar as guardadas no navegador */
export function restoreMedidas(j) {
    state.medidas = j.medidas && typeof j.medidas === 'object' ? sanearMedidas(j.medidas) : guardadas;
    abas.forEach(a => a.mostrar());
}

/**
 * Seções de responsáveis, timbre e dados do relatório: padrões (cargos e timbres), sugestões nos campos,
 * lista de responsáveis e lista de dados. Refaz as sugestões quando o catálogo do usuário muda.
 */
import { initCombobox } from '#interface/componentes/govbr-ds-mod/combobox/combobox.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { bus, state } from '../nucleo/aplicativo-estado.js';
import { initDatePickers } from '#interface/componentes/govbr-ds-mod/datetimepicker/datetimepicker.js';
import { loadRoleDefaults, syncTeamLists } from '#modulos/equipe/team.js';
import { loadTimbreDefaults, syncTimbreList } from '#modulos/equipe/timbre.js';
import { initResponsaveis } from '../report/responsaveis.js';
import { initDados, syncDadosOpcoes } from '../report/dados-cartao.js';
import { byId as $ } from '#interface/componentes/dom.js';

export async function initEquipe(agendar) {
    await loadRoleDefaults(m => showToast(m, 5000, 'erro'));
    await loadTimbreDefaults(m => showToast(m, 5000, 'erro'));
    ['timbre-text', 'resp-name', 'resp-role'].forEach(id => initCombobox($(id)));
    const sugestoesEquipe = () => { syncTeamLists(); syncTimbreList(); };
    sugestoesEquipe(); bus.on('user-catalog-change', sugestoesEquipe);
    initResponsaveis(agendar); initDatePickers();
    initCombobox($('dado-rotulo')); initCombobox($('dado-valor'));
    initDados(agendar);
    bus.on('user-catalog-change', syncDadosOpcoes);
}

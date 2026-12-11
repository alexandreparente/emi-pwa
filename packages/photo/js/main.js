import { initUploadButtons } from '../componentes/govbr-ds-mod/upload/upload.js';
import { initCombobox } from '../componentes/govbr-ds-mod/combobox/combobox.js';
import { loadLogoCatalog } from './catalogos/logotipos.js';
import { initGallery } from './logotipos/gallery.js';
import { initLogo } from './logotipos/logo.js';
import { initMapControls } from './mapas/controls.js';
import { loadProviders, syncUserProviders } from './catalogos/provedores.js';
import { initKml } from './mapas/kml.js';
import { initTelemetryToggle } from './fotos/info.js';
import { initQueue } from './fotos/queue.js';
import { initReport } from './report/init.js';
import { renderReport } from './report/render.js';
import { initResponsibles } from './report/responsibles.js';
import { zoom } from './ui/zoom-previa.js';
import { initMenusTabela } from './ui/menu-tabela.js';
import { initSettings } from './ui/definicoes.js';
import { initAppearance } from './ui/aparencia.js';
import { bus, requestRefresh, state } from './nucleo/estado.js';
import { loadUserCatalog } from './persistencia/itens-usuario.js';
import { carregarPadroes } from './persistencia/padroes.js';
import { loadThemes, syncUserThemes } from './catalogos/temas.js';
import { iniciarNumero } from '../componentes/govbr-ds-mod/numero/numero.js';
import { iniciarTooltip } from '../componentes/govbr-ds-mod/tooltip/tooltip.js';
import { initSelects } from '../componentes/govbr-ds-mod/select/select.js';
import { initConditional } from './ui/conditional.js';
import { initDatePickers } from '../componentes/govbr-ds-mod/datetimepicker/datetimepicker.js';
import { initHelp } from './ui/help.js';
import { iniciarPainel } from './ui/painel.js';
import { initLock } from './ui/lock.js';
import { showToast } from '../componentes/govbr-ds-mod/toast/toast.js';
import { loadRoleDefaults, syncTeamLists } from './equipe/team.js';
import { loadTimbreDefaults, syncTimbreList } from './equipe/timbre.js';
import { initUserSettings } from './ui/configuracoes/app.js';
import { initGeral } from './ui/geral.js';
import { carregarVersao, showVersion } from './ui/version.js';
import { registrarPortas } from './nucleo/util/portas.js';
import { registrarServiceWorker } from './ui/pwa.js';
import { initComplementos } from './ui/complementos.js';
import * as itensUsuario from './persistencia/itens-usuario.js';
import * as padroes from './persistencia/padroes.js';
import * as temas from './catalogos/temas.js';
import { MODELO as modeloTema } from './nucleo/tema/campos-tema.js';
import { PREVIA as previaTema } from './editores/temas/previa.js';

// Raiz de composição: o que o código comum precisa deste aplicativo (ver nucleo/util/portas.js)
registrarPortas({ itensUsuario, padroes, temas, modeloTema, previaTema });
registrarServiceWorker();   // abre sem internet depois da primeira visita

/**
 * EMIPhoto — ponto de entrada. Liga os módulos na ordem correta e desenha o relatório inicial.
 */

async function iniciar() {
    iniciarPainel();   // primeiro, antes de qualquer await: o botão do menu responde sem esperar o manifesto (D1, D6)
    await carregarVersao();
    showVersion();
    initHelp();
    initTelemetryToggle();
    // Listas de itens/ (temas, logotipos e provedores de mapa) e fontes, antes da aparência e do primeiro desenho
    const notify = (text) => showToast(text, 6000);
    await Promise.all([loadUserCatalog(notify), carregarPadroes(notify)]);   // temas, logotipos e mapas base salvos em Configurações (armazenamento do navegador)
    await Promise.all([loadThemes(), loadLogoCatalog(notify), loadProviders(notify), loadRoleDefaults(notify), loadTimbreDefaults(notify)]);
    syncUserThemes();   // os temas do usuário entram depois dos de itens/temas
    initUploadButtons();   // botões de upload focáveis com Tab
    document.querySelectorAll('.br-combobox input, .br-combobox textarea').forEach(initCombobox);   // antes das sugestões, que são gravadas no combobox
    syncTeamLists();     // sugestões de nome e cargo do cartão Responsável
    syncTimbreList();    // sugestões do Texto do timbre (cartão Cabeçalho)
    // Ao adicionar ou remover um item em Configurações, as listas do formulário são refeitas
    bus.on('user-catalog-change', () => {
        syncUserThemes();
        syncUserProviders();
        syncTeamLists();
        syncTimbreList();
        requestRefresh();
    });
    iniciarNumero(); iniciarTooltip();   // componentes: setas nos campos numéricos e dica em preto sobre branco
    initSelects();      // br-select do DS sobre os <select> (depois das listas, que acrescentam opções)
    initDatePickers();  // DateTimePicker do DS no campo Data (antes de initResponsibles, que define a data de hoje)
    initAppearance();   // antes dos demais ouvintes: o redesenho já usa os valores atualizados
    initLogo(state, requestRefresh, { alinhamento: true, escala: true });
    initGallery(state);
    initQueue();
    initMapControls();
    initKml();
    initResponsibles();
    zoom.init();
    initMenusTabela();
    initReport();
    initSettings();
    initConditional();
    initLock();
    initUserSettings();
    initComplementos();   // Configurações > Geral > Complementos
    await initGeral();   // compressão (Configurações > Geral), antes do primeiro relatório
    renderReport();
}

// Falha na carga (itens/, armazenamento do navegador...): o aviso aparece no lugar das páginas, em vez de uma tela em branco
iniciar().catch(e => {
    const aviso = document.createElement('p');
    aviso.className = 'aviso erro';
    aviso.textContent = 'Falha ao iniciar: ' + e.message;
    document.getElementById('report-pages').replaceChildren(aviso);
    console.error(e);
});

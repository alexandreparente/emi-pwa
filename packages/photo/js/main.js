import { criarMensagem } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { initUploadButtons } from '#interface/componentes/govbr-ds-mod/upload/upload.js';
import { initCombobox } from '#interface/componentes/govbr-ds-mod/combobox/combobox.js';
import { loadLogoCatalog } from '#plataforma/catalogos/logotipos.js';
import { initGallery } from '#modulos/logotipos/logotipos-galeria.js';
import { initLogo } from '#modulos/logotipos/logo.js';
import { initAjusteDeMapas } from './mapas/ajuste.js';
import { initMapControls } from './mapas/controls.js';
import { loadProviders, syncUserProviders } from './catalogos/provedores.js';
import { initKml } from './mapas/kml.js';
import { initTelemetryToggle } from './fotos/info.js';
import { initQueue } from './fotos/queue.js';
import { initReport } from './report/init.js';
import { renderReport } from './report/render.js';
import { initResponsibles } from './report/responsibles.js';
import { zoom } from './ui/zoom-previa.js';
import { initMenusTabela } from '#interface/ui/menu-tabela.js';
import { initSettings } from './ui/definicoes.js';
import { initAppearance } from './ui/aparencia.js';
import { bus, requestRefresh, state } from './nucleo/aplicativo-estado.js';
import { loadUserCatalog } from './persistencia/itens-usuario.js';
import { carregarPadroes } from './persistencia/padroes.js';
import { loadThemes, syncUserThemes } from './catalogos/temas.js';
import { iniciarNumero } from '#interface/componentes/govbr-ds-mod/numero/numero.js';
import { iniciarTooltip } from '#interface/componentes/govbr-ds-mod/tooltip/tooltip.js';
import { initSelects } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { initConditional } from './ui/conditional.js';
import { initDatePickers } from '#interface/componentes/govbr-ds-mod/datetimepicker/datetimepicker.js';
import { initHelp } from '#modulos/ui/help.js';
import { iniciarPainel } from '#interface/ui/painel.js';
import { initLock } from './ui/lock.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { loadRoleDefaults, syncTeamLists } from '#modulos/equipe/team.js';
import { loadTimbreDefaults, syncTimbreList } from '#modulos/equipe/timbre.js';
import { initUserSettings } from './ui/configuracoes/configuracoes-composicao.js';
import { initGeral, dicasLigadas } from './ui/geral.js';
import { carregarVersao, showVersion } from '#plataforma/ui/version.js';
import { registrarPortas } from '#nucleo/util/portas.js';
import { registrarServiceWorker } from '#plataforma/ui/pwa.js';
import { initComplementos } from '#modulos/ui/complementos-aba.js';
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
    const notify = (text) => showToast(text, 'erro');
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
    // componentes: setas nos campos numéricos e dica em preto sobre branco, só com Configurações > Geral > Habilitar dicas
    iniciarNumero(); iniciarTooltip({ ativo: dicasLigadas });
    initSelects();      // br-select do DS sobre os <select> (depois das listas, que acrescentam opções)
    initDatePickers();  // DateTimePicker do DS no campo Data (antes de initResponsibles, que define a data de hoje)
    initAppearance();   // antes dos demais ouvintes: o redesenho já usa os valores atualizados
    initLogo(state, requestRefresh, { alinhamento: true, escala: true });
    initGallery(state);
    initQueue();
    initMapControls();
    initAjusteDeMapas();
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
    document.getElementById('report-pages').replaceChildren(criarMensagem('Falha ao iniciar: ' + e.message, 'erro', 'aviso erro'));
    console.error(e);
});

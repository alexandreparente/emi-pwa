import { initSelects } from '../componentes/govbr-ds-mod/select/select.js';
import { iniciarTooltip } from '../componentes/govbr-ds-mod/tooltip/tooltip.js';
import { iniciarNumero } from '../componentes/govbr-ds-mod/numero/numero.js';
import { initUploadButtons } from '../componentes/govbr-ds-mod/upload/upload.js';
import { showToast } from '../componentes/govbr-ds-mod/toast/toast.js';
import { carregarVersao, showVersion } from './ui/version.js';
import { initHelp } from './ui/help.js';
import { iniciarPainel } from './ui/painel.js';
import { iniciarPartes } from './ui/partes.js';
import { iniciarCaixa } from './ui/caixa.js';
import { registrarServiceWorker } from './ui/pwa.js';
import { initComplementos } from './ui/complementos.js';
import { iniciarFerramentas } from './ui/ferramentas.js';
import { iniciarConfiguracoes } from './ui/configuracoes/app.js';
import { carregarProvedores } from './catalogos/provedores.js';
import { lerProjeto } from './persistencia/projeto.js';
import { criarMapa } from './mapa/mapa.js';
import { iniciarCamadas } from './camadas/camadas.js';
import { iniciarEdicao } from './edicao/edicao.js';
import { iniciarContexto } from './contexto/contexto.js';
import { iniciarRotulos } from './rotulos/rotulos.js';
import { criarPosicao } from './gps/posicao.js';
import { iniciarTrilha } from './gps/trilha.js';
import { iniciarColeta } from './gps/coleta-tela.js';
import { iniciarExportar } from './exportar/exportar.js';
import { iniciarTabela } from './tabela/tabela.js';
import { initMenusTabela } from './ui/menu-tabela.js';
import { bus } from './nucleo/estado.js';

/**
 * EMIMap — raiz de composição: lê a versão, os mapas base, as preferências e o trabalho guardado, cria o mapa e entrega
 * a ele as seções (camadas, edição, menu de contexto, rótulos, GPS, tabela de atributos, exportação). As seções conversam pelo bus (nucleo/estado.js).
 * Não usa as portas do compartilhado (nucleo/util/portas.js): não tem temas, logotipos nem itens do usuário.
 */
registrarServiceWorker();   // abre sem internet depois da primeira visita (o mapa base continua precisando de rede)

async function iniciar() {
    const notify = (texto) => showToast(texto, 6000);
    await carregarVersao();
    showVersion();
    initHelp();
    iniciarPartes(iniciarPainel());
    iniciarCaixa();
    initUploadButtons();
    const [provedores, projeto] = await Promise.all([carregarProvedores(notify), lerProjeto().catch((e) => {
        notify('Não foi possível ler as camadas guardadas (' + e.message + ').');
        return { camadas: [], trilha: [] };
    })]);
    const mapa = criarMapa(provedores);
    initSelects();
    iniciarNumero(); iniciarTooltip();   // componentes: setas nos campos numéricos e dica em preto sobre branco
    await iniciarConfiguracoes(notify);
    initComplementos();
    iniciarFerramentas();
    iniciarCamadas(mapa, projeto.camadas, notify);
    iniciarEdicao(mapa, notify);
    iniciarContexto(mapa, notify);
    iniciarRotulos(mapa);
    const posicao = criarPosicao(mapa, notify);
    iniciarTrilha(mapa, posicao, projeto.trilha, notify);
    iniciarColeta(mapa, posicao, notify);
    iniciarTabela(notify);
    initMenusTabela();
    iniciarExportar(notify);
    if (projeto.camadas.length || projeto.trilha.length) bus.emit('ajustar');
}

// Falha na carga: o aviso aparece no lugar do mapa, em vez de uma tela em branco
iniciar().catch(e => {
    const aviso = document.createElement('p');
    aviso.className = 'aviso erro';
    aviso.textContent = 'Falha ao iniciar: ' + e.message;
    document.getElementById('mapa').replaceChildren(aviso);
    console.error(e);
});

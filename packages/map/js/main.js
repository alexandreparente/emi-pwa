import { criarMensagem } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { initSelects } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { iniciarTooltip } from '#interface/componentes/govbr-ds-mod/tooltip/tooltip.js';
import { iniciarNumero } from '#interface/componentes/govbr-ds-mod/numero/numero.js';
import { initUploadButtons } from '#interface/componentes/govbr-ds-mod/upload/upload.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { carregarVersao, showVersion } from '#plataforma/ui/version.js';
import { initHelp } from '#modulos/ui/help.js';
import { iniciarPainel } from '#interface/ui/painel.js';
import { iniciarPartes } from './ui/partes.js';
import { registrarServiceWorker } from '#plataforma/ui/pwa.js';
import { initComplementos } from '#modulos/ui/complementos-aba.js';
import { iniciarFerramentas } from './ui/ferramentas.js';
import { iniciarConfiguracoes } from './ui/configuracoes/configuracoes-composicao.js';
import { carregarProvedores } from './catalogos/provedores.js';
import { lerProjeto } from './persistencia/projeto.js';
import { criarMapa } from './mapa/mapa.js';
import { iniciarCamadas } from './camadas/camadas-cartao.js';
import { iniciarEdicao } from './edicao/edicao-camada.js';
import { iniciarBuffer } from './edicao/buffer-ferramenta.js';
import { iniciarMesclarCamadas } from './edicao/mesclar-camadas.js';
import { iniciarCaixaDelimitadora } from './edicao/caixa-ferramenta.js';
import { iniciarCentroide } from './edicao/centroide-ferramenta.js';
import { iniciarContexto } from './contexto/contexto.js';
import { iniciarRotulos } from './rotulos/rotulos-botoes.js';
import { criarPosicao } from './gps/posicao.js';
import { iniciarTrilha } from './gps/trilha.js';
import { iniciarExportar } from './exportar/exportar-botao.js';
import { iniciarTabela } from './tabela/tabela.js';
import { iniciarPesquisa } from './pesquisa/pesquisa-barra.js';
import { initMenusTabela } from '#interface/ui/menu-tabela.js';
import { bus, state } from './nucleo/aplicativo-estado.js';

/**
 * EMIMap — raiz de composição: lê a versão, os mapas base, as preferências e o trabalho guardado, cria o mapa e entrega
 * a ele as seções (camadas, edição, menu de contexto, rótulos, GPS, tabela de atributos, pesquisa e rota sem internet, exportação). As seções conversam pelo bus (nucleo/aplicativo-estado.js).
 * Não usa as portas do compartilhado (nucleo/util/portas.js): não tem temas, logotipos nem itens do usuário.
 */
registrarServiceWorker();   // abre sem internet depois da primeira visita (o mapa base continua precisando de rede)

async function iniciar() {
    // avisos (variantes do DS, toast.js): 'info' (padrão), 'sucesso', 'aviso' e 'dica' somem em 3 s (DURACAO, toast.js); 'erro' fica até ser
    // fechado. Pequenos, no canto do mapa e sem receber cliques, fora o X do erro (tokens-app.css).
    // tipo 'dica' (orientação ao escolher uma ferramenta) só sai com Configurações > Geral > Habilitar dicas (desligada por padrão)
    const notify = (texto, tipo) => {
        if (tipo === 'dica' && !state.preferencias.dicas) return;
        showToast(texto, tipo === 'dica' ? 'info' : tipo || 'info');
    };
    const painel = iniciarPainel();   // primeiro, antes de qualquer await: o botão do menu responde sem esperar o manifesto (D1, D6)
    await carregarVersao();
    showVersion();
    initHelp();
    iniciarPartes(painel);
    initUploadButtons();
    const [provedores, projeto] = await Promise.all([carregarProvedores((t) => notify(t, 'erro')), lerProjeto().catch((e) => {
        notify('Não foi possível ler as camadas guardadas (' + e.message + ').', 'erro');
        return { camadas: [], trilha: [] };
    })]);
    initSelects();
    iniciarNumero();   // componentes: setas nos campos numéricos
    // dica do nome dos botões (só mouse e teclado), também só com Habilitar dicas; a do GPS (data-dica-sempre) traz dados e sai sempre
    iniciarTooltip({ ativo: () => state.preferencias.dicas === true });
    await iniciarConfiguracoes(notify, provedores);   // antes do mapa: as preferências dizem o mapa base
    const mapa = criarMapa({ ...provedores, notify });
    initComplementos();
    iniciarFerramentas(painel);
    iniciarCamadas(mapa, projeto.camadas, notify);
    iniciarEdicao(mapa, notify);
    iniciarBuffer();
    iniciarMesclarCamadas();
    iniciarCaixaDelimitadora(notify);
    iniciarCentroide();
    iniciarContexto(mapa, notify);
    iniciarRotulos(mapa);
    const posicao = criarPosicao(mapa, notify);
    iniciarTrilha(mapa, posicao, projeto.trilha, notify);
    iniciarTabela(notify);
    iniciarPesquisa(mapa, posicao, notify);
    initMenusTabela();
    iniciarExportar(notify);
    if (projeto.camadas.length || projeto.trilha.length) bus.emit('ajustar');
    bus.emit('selecionar-camada', projeto.camadas.length ? projeto.camadas[0].id : 'trilha');   // ao abrir, a primeira da lista fica selecionada; sem camadas, a trilha
}

// Falha na carga: o aviso aparece no lugar do mapa, em vez de uma tela em branco
iniciar().catch(e => {
    document.getElementById('mapa').replaceChildren(criarMensagem('Falha ao iniciar: ' + e.message, 'erro', 'aviso erro'));
    console.error(e);
});

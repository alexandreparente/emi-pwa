import { criarMensagem } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { pageDims } from './nucleo/layout/model.js';
import { iniciarNumero } from '#interface/componentes/govbr-ds-mod/numero/numero.js';
import { iniciarTooltip } from '#interface/componentes/govbr-ds-mod/tooltip/tooltip.js';
import { initUploadButtons } from '#interface/componentes/govbr-ds-mod/upload/upload.js';
import { initEditor } from './editores/modelos/editor-modelos.js';
import { computeDocumento } from './nucleo/layout/compute.js';
import { buildPages } from './nucleo/render/page-dom.js';
import { initMenusTabela } from '#interface/ui/menu-tabela.js';
import { initGeoPdf } from './ui/geopdf.js';
import { initCamadas } from './camadas/camadas-cartao.js';
import { carregarXyzOficiais } from './catalogos/provedores.js';
import { carregarPadroes } from './persistencia/padroes.js';
import { initFontes, atualizarSugestoesFontes } from './report/fontes.js';
import { initCombobox } from '#interface/componentes/govbr-ds-mod/combobox/combobox.js';
import { initImagens } from './imagens/imagens-cartao.js';
import { initNotas } from './notas/notas-cartao.js';
import { aoDesenharPaginas, initAjusteDeMapas } from './ui/ajuste-mapa.js';
import { initEdicaoNoLayout } from './ui/edicao-layout.js';
import { initSelects } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { createZoom } from '#interface/ui/zoom.js';
import { initHelp } from '#modulos/ui/help.js';
import { iniciarPainel } from '#interface/ui/painel.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { state, bus } from './nucleo/aplicativo-estado.js';
import { renderDados } from './report/dados-cartao.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { initModelos } from './modelos/seletor.js';
import { initCarga } from './camadas/carga.js';
import { initDefinicoes } from './ui/definicoes-tela.js';
import { carregarImagens } from './imagens/carregar.js';
import { medirTituloLocalizacao, atualizarLocalizacao, atualizarMunicipio } from './report/localizacao.js';
import { atualizarMunicipiosMapa } from './report/municipios-mapa.js';
import { avisarEstouro, atualizarEscala, atualizarEstado } from './ui/tela-estado.js';
import { semearCentroide, temArea, definirArea, inserirAreaDoArquivo, tirarAreasOrfas } from './report/dados-lista.js';
import { initUserSettings, fontesSugeridas } from './ui/configuracoes/configuracoes-composicao.js';
import { initEquipe } from './inicio/equipe.js';
import { initPapel } from './inicio/papel.js';
import { carregarCatalogos } from './inicio/catalogos.js';
import { initPagina } from './inicio/pagina.js';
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

let timer = 0;
const zoom = createZoom({
    viewport: document.getElementById('report-viewport'), pages: document.getElementById('report-pages'),
    levelLabel: document.getElementById('rp-zoom-level'), getWidthMm: () => (state.modelo ? pageDims(state.modelo.pagina).w : 297)
});
const ATRASO_RENDER_MS = 60;   // agrupa várias alterações seguidas em um único render
const agendar = () => { clearTimeout(timer); timer = setTimeout(render, ATRASO_RENDER_MS); };
bus.on('refresh', agendar);

/* Cards e módulos criados em init(); as funções que os referenciam recebem getters, pois nascem antes deles */
let editor = null, imagens = null, notas = null, camadas = null, modelos = null, carga = null, definicoes = null;

/* ---------- desenho ---------- */
function render() {
    if (!state.modelo) return;
    state.doc = computeDocumento({ camadas: state.arquivos, modelo: state.modelo, escala: state.escala, escalas: state.escalas, ordem: state.ordem, enquadramentos: state.enquadramentos, medicao: state.medidas.medicao });
    $('viewer-vazio').hidden = !!state.doc; $('report-pages').hidden = !state.doc;   // sem camadas: tela azul com o aviso
    $('report-viewport').classList.toggle('is-empty', !state.doc);
    semearCentroide();
    renderDados();   // os itens calculados da lista da seção Dados dependem do documento
    state.agora = new Date();
    const { pagina, paginas } = buildPages({ modelo: state.modelo, doc: state.doc, st: state, tema: state.tema });
    $('report-pages').innerHTML = paginas.join('');
    $('report-page-style').textContent = `@page{size:${pagina.w}mm ${pagina.h}mm;margin:0}`;
    zoom.fit();
    avisarEstouro();
    atualizarEscala();
    atualizarEstado(notas);
    carregarImagens(agendar);
    medirTituloLocalizacao();
    atualizarLocalizacao(agendar);
    atualizarMunicipio(agendar);
    atualizarMunicipiosMapa(agendar);
    aoDesenharPaginas();
}


/* ---------- inicialização ---------- */
async function init() {
    iniciarPainel();   // primeiro, antes de qualquer await: o botão do menu responde sem esperar catálogos (D1)
    modelos = initModelos({ agendar, imagens: () => imagens, notas: () => notas });
    carga = initCarga({ agendar, camadas: () => camadas, dados: { inserirArea: inserirAreaDoArquivo, tirarOrfas: tirarAreasOrfas, render: renderDados } });
    definicoes = initDefinicoes({ agendar, aplicarModelo: modelos.aplicar, aoMudarVetores: carga.aoMudar, imagens: () => imagens, notas: () => notas });
    // componentes: setas nos campos numéricos e dica em preto sobre branco, só com Configurações > Geral > Habilitar dicas
    iniciarNumero(); iniciarTooltip({ ativo: () => state.dicas === true });
    initUploadButtons();                 // botões de carregar arquivo focáveis com Tab (Enter/Espaço abrem o seletor)
    await carregarPadroes(m => showToast(m, 'erro'));
    await carregarXyzOficiais(m => showToast(m, 'erro'));
    const cat = await carregarCatalogos();   // modelos, versão, STAC, itens do usuário, logotipos, nortes, escalas, legendas, fontes e dados
    $('modelo').innerHTML = modelos.opcoes(cat.modelos);
    imagens = initImagens({ agendar });
    notas = initNotas({ agendar });
    imagens.montarFontes();
    modelos.montar();
    bus.on('user-catalog-change', () => { imagens.montarFontes(); imagens.atualizarBases(); imagens.atualizarComposicoes(); modelos.montar(); });
    initUserSettings({ stacs: () => state.fonteStacOficiais, composicoes: () => state.composicoesOficiais, rampas: () => state.rampasCores, legendas: () => state.legendasOficiais, fontes: () => state.fontesOficiais, fontesPadrao: () => state.fontesPadrao || [], dados: () => state.dadosOficiais,
        modelos: { oficiais: () => state.modelosOficiais.map(m => ({ label: m.nome, key: m.id })), padrao: () => cat.padrao, oficial: (id) => state.modelosOficiais.find(m => m.id === id), abrirEditor: (item) => editor.abrir(item.modelo, item), novo: () => editor.abrir(modelos.modeloEmBranco(), null), importar: modelos.importar } });
    initComplementos();   // Configurações > Geral > Complementos
    camadas = initCamadas({
        modelos: carga.modelosCamada, temArea: (c) => temArea(c), definirArea: (c, ligado) => definirArea(c, ligado),
        aoMudar: () => { renderDados(); carga.aoMudar(); }, aoRemover: carga.remover, aoMover: carga.mover, aoMunicipios: (v) => { state.municipiosVisivel = v; agendar(); }, aoPrincipal: (c) => { if (!c.principal) { carga.tornarPrincipal(c); carga.aoMudar(); } },
        aoLimpar: () => { state.arquivos.length = 0; carga.aoMudar(); }
    });
    initCombobox($('fonte-texto')); initFontes(agendar, fontesSugeridas);
    bus.on('user-catalog-change', () => { atualizarSugestoesFontes(); agendar(); });
    await initEquipe(agendar);   // responsáveis, timbre e dados do relatório
    await initPapel(agendar);    // logotipos, norte, escala, decorações, geral e temas
    imagens.aplicarColecaoPadrao(false);
    imagens.carregarColecoes();

    editor = initEditor({ ...modelos.opcoesEditor(), aviso: (m) => showToast(m, 'aviso'), erro: (m) => showToast(m, 'erro') });
    initPagina({ agendar, render, modelos, imagens, carga, definicoes });
    zoom.init(); initHelp(); initMenusTabela();
    initEdicaoNoLayout({ raiz: $('report-pages'), aoMudar: agendar });
    initAjusteDeMapas({ raiz: $('report-pages'), aoMudar: agendar });
    initGeoPdf();
    definicoes.sincronizarCampos();
    definicoes.aplicarPadroes(cat);
    $('modelo').value = state.modeloId;
    atualizarEscala();
    initSelects();   // br-select do GovBR-DS (as opções precisam existir antes)
    window.__emilayout = { st: state, render, carregarArquivos: carga.carregarArquivos, aplicarModelo: modelos.aplicar, camadas };   // gancho de teste: tests/ lê e comanda o estado por aqui (documentado no README)
}

init().catch(e => { document.getElementById('report-pages').replaceChildren(criarMensagem('Falha ao iniciar: ' + e.message, 'erro', 'aviso erro')); });
/**
 * Carrega os catálogos antes de qualquer seção: modelos, versão, fontes STAC, rampas de cores, composições de bandas, itens do usuário,
 * logotipos, setas de norte, escalas gráficas, legendas, fontes e dados padrão.
 * Recebe o estado e devolve o catálogo de modelos (`{ modelos, avisos, padrao }`).
 */
import { criarMensagem } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { loadCatalogoModelos } from '../nucleo/layout/model.js';
import { getJson } from '../catalogos/json.js';
import { parseDadosList } from '../nucleo/util/dados-blocos.js';
import { resolverRampas } from '../nucleo/stac/composicoes.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { loadUserCatalog } from '../persistencia/itens-usuario.js';
import { loadLogoCatalog } from '#plataforma/catalogos/logotipos.js';
import { loadNorteCatalog } from '../catalogos/nortes.js';
import { loadEscalaCatalog, ESCALAS, DEFAULT_ESCALA_ID } from '../catalogos/escalas-graficas.js';

export async function carregarCatalogos() {
    const cat = await loadCatalogoModelos(getJson('itens/modelos/'));
    state.modelosOficiais = cat.modelos; state.modelos = cat.modelos;
    // a versão vem só do manifesto (manifest.webmanifest)
    const { version } = await getJson('')('manifest.webmanifest');
    document.querySelectorAll('[data-versao]').forEach(e => { e.textContent = version; });
    document.title = `EMILayout - Versão ${version}`;
    $('avisos-catalogo').replaceChildren(...cat.avisos.map(a => criarMensagem(a, 'erro', 'aviso erro')));
    try {
        const s = await getJson('itens/stac/')('fontes.json');
        state.fonteStacOficiais = s.fontes; state.stac.fonteId = s.padrao; state.fonteStacPadrao = s.padrao;
    } catch (e) { $('stac-info').textContent = 'Catálogo STAC indisponível: ' + e.message; }
    try { state.rampasCores = (await getJson('itens/rampas/')('rampas.json')).rampas || []; } catch (e) { showToast('Rampas de cores indisponíveis: ' + e.message, 5000, 'erro'); }
    try { const c = await getJson('itens/stac/')('composicoes.json'); state.composicoesOficiais = resolverRampas(c.composicoes, state.rampasCores); state.bandasEquivalentes = c.equivalencias || {}; } catch (e) { showToast('Composições padrão indisponíveis: ' + e.message, 5000, 'erro'); }
    await loadUserCatalog(m => showToast(m, 5000, 'erro'));
    await loadLogoCatalog(m => showToast(m, 5000, 'erro'));
    await loadNorteCatalog(m => showToast(m, 5000, 'erro'));
    await loadEscalaCatalog(m => showToast(m, 5000, 'erro'));
    state.escalasGraficas = { lista: ESCALAS, padrao: DEFAULT_ESCALA_ID };   // o núcleo (render-mapa) desenha a barra pelo estado
    try { state.legendasOficiais = (await getJson('itens/legendas/')('legendas.json')).legendas || []; } catch (e) { showToast('Legendas padrão indisponíveis: ' + e.message, 5000, 'erro'); }
    try { const f = await getJson('itens/fontes/')('fontes.json'); state.fontesOficiais = f.fontes || []; state.fontesPadrao = f.padrao || []; } catch (e) { showToast('Fontes padrão indisponíveis: ' + e.message, 5000, 'erro'); }
    try { state.dadosOficiais = parseDadosList(await getJson('itens/dados/')('dados.json')); } catch (e) { showToast('Dados padrão indisponíveis: ' + e.message, 5000, 'erro'); }
    return cat;
}

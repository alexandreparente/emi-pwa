import { state } from '../nucleo/aplicativo-estado.js';
import { restaurarCamada, novoIdArquivo } from '../nucleo/camadas/modelo-camada.js';
import { reconciliar, ordenarArquivos } from '../nucleo/camadas/camadas-ordem.js';
import { limparEstilos } from '../nucleo/camadas/estilo-fixas.js';
import { textoInvalidez } from '../nucleo/camadas/avisos.js';
import { validarFeicoes } from '#nucleo/geo/geometria.js';
import { parseVector } from '#nucleo/vector/readers.js';
import { parteDoTipo } from '#nucleo/vector/por-tipo.js';
import { todosProvedores } from '../catalogos/provedores.js';
import { MAX_IMAGENS, limparLigacoes } from '../nucleo/layout/imagens.js';
import { limparEnquadramentos } from '../nucleo/layout/compute.js';
import { padroesDe } from '../persistencia/padroes.js';
import { restoreFontes, fontesValidas, renderFontes } from '../report/fontes.js';
import { restoreResp } from '../report/responsaveis.js';
import { restoreDados, renderDados } from '../report/dados-cartao.js';
import { semearDadosPadrao } from '../report/dados-lista.js';
import { defaultTimbreList, timbreOptions } from '#modulos/equipe/timbre.js';
import { restoreLogos } from '#modulos/logotipos/logo.js';
import { restoreNorte } from '../norte/norte.js';
import { restoreEscala } from './escala.js';
import { restoreDecoracoes } from './decoracoes.js';
import { restoreLegendaColunas } from './legenda-colunas.js';
import { restoreMedidas } from './medidas.js';
import { restoreTema } from './aparencia.js';
import { limparTitulosBloco } from '../nucleo/blocos/titulo.js';
import { fontesEfetivas } from './configuracoes/configuracoes-composicao.js';
import { resizeCombobox } from '#interface/componentes/govbr-ds-mod/combobox/combobox.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { byId as $ } from '#interface/componentes/dom.js';


/**
 * Do arquivo de definições (e dos itens padrão de Configurações) para o estado e para os campos da tela.
 * @param {object} o { aplicarModelo, aoMudarVetores, imagens, notas } — `imagens` e `notas` são funções que devolvem os cards
 */
export function initDefinicoes({ agendar, aplicarModelo, aoMudarVetores, imagens, notas }) {
    /** Estado → campos da seção Layout (título, timbre, cabeçalho) */
    function sincronizarCampos() {
        $('titulo').value = state.titulo;
        $('timbre-text').value = state.timbre; resizeCombobox($('timbre-text'));
        [['cabecalho-paginas', state.cabecalho]].forEach(([id, v]) => { $(id).value = v; refreshSelect($(id)); });
    }

    /** Aplica um arquivo de definições já validado (persistencia/definicoes-arquivo.js) */
    function aplicar(j) {
        state.titulo = j.titulo || '';
        state.timbre = j.timbre || ''; state.cabecalho = j.cabecalho === 'todas' ? 'todas' : 'primeira';
        state.arquivos = []; state.escala = state.escalas.includes(j.escala) ? j.escala : 0;
        state.enquadramentos = limparEnquadramentos(j.enquadramentos); state.mapasJuntos = j.mapasJuntos !== false;
        (j.arquivos || []).forEach(a => {
            try {
                const { features } = parteDoTipo(parseVector(a.text, a.file), a.geometria);
                const invalida = textoInvalidez(validarFeicoes(features));
                if (invalida) throw new Error(invalida);   // mesma regra do carregamento: camada inválida não entra
                state.arquivos.push(restaurarCamada({ ...a, id: a.id || novoIdArquivo() }, features));
            } catch (e) { showToast(`Não foi possível reler ${a.file}: ${e.message}`, 'erro'); }
        });
        state.municipiosVisivel = j.municipiosVisivel !== false; state.malhaMapa = null; state.estiloFixas = limparEstilos(j.estiloFixas);
        state.ordem = reconciliar(Array.isArray(j.ordemCamadas) ? j.ordemCamadas.filter(x => typeof x === 'string') : [], state.arquivos);
        state.arquivos = ordenarArquivos(state.ordem, state.arquivos);
        state.notas = (j.notas && typeof j.notas === 'object' && !Array.isArray(j.notas)) ? Object.fromEntries(Object.entries(j.notas).filter(([, v]) => typeof v === 'string' && v.trim())) : {};
        state.imagens.forEach(im => { if (im && im.url) URL.revokeObjectURL(im.url); });
        state.imagens = (Array.isArray(j.imagens) ? j.imagens : []).slice(0, MAX_IMAGENS).map(v => {
            if (v && v.tipo === 'xyz') { const p = todosProvedores().find(x => x.id === v.providerId); return p ? { tipo: 'xyz', provider: p } : null; }
            return v && v.tipo === 'stac' && v.item ? { tipo: 'stac', item: v.item, fonteId: v.fonteId, fonte: state.stac.fontes.find(f => f.id === v.fonteId), ...(typeof v.ligada === 'string' ? { ligada: v.ligada.slice(0, 300) } : {}) } : null;
        }).filter(Boolean);
        state.imagens = limparLigacoes(state.imagens);   // par ligado (diferença de duas datas) que não se forma mais perde a marca
        if (j.colecoes) $('stac-colecao').value = j.colecoes.join(', ');
        state.titulosBloco = limparTitulosBloco(j.titulosBloco);
        restoreFontes(j); restoreResp(j); restoreDados(j); state.dadosAuto = { centroide: !!(j.dadosAuto && j.dadosAuto.centroide), municipio: !!(j.dadosAuto && j.dadosAuto.municipio) }; restoreEscala(j); restoreMedidas(j); restoreDecoracoes(j); restoreLegendaColunas(j); restoreNorte(j).then(agendar); restoreTema(j).then(agendar); restoreLogos(j).then(agendar);
        $('modelo').value = j.modeloId; refreshSelect($('modelo')); sincronizarCampos(); aplicarModelo(j.modeloId); aoMudarVetores(); imagens().atualizarMapas(); notas().recarregar();
    }

    /** Itens padrão (estrelas de Configurações; sem escolha do usuário valem os do aplicativo): já vêm selecionados ao abrir o layout */
    function aplicarPadroes(cat) {
        const idModelo = padroesDe('modelos', [cat.padrao]).find(id => state.modelos.some(m => m.id === id));
        aplicarModelo(idModelo || cat.padrao || (cat.modelos[0] && cat.modelos[0].id));
        const stacs = padroesDe('stacs', [state.fonteStacPadrao]).find(id => state.stac.fontes.some(f => f.id === id));
        if (stacs) { state.stac.fonteId = stacs; imagens().montarFontes(); }
        const nomeTimbre = padroesDe('timbres', defaultTimbreList().slice(0, 1).map(t => t.name)).find(n => timbreOptions().some(o => o.label === n));
        const timbre = timbreOptions().find(o => o.label === nomeTimbre);
        if (timbre) state.timbre = timbre.value;
        sincronizarCampos();
        // as marcadas com a estrela (chave do original ou id do item do usuário), com o texto que vale (a versão do usuário, se houver)
        const efetivas = fontesEfetivas();
        state.fontesLista = fontesValidas(padroesDe('fontes', state.fontesPadrao || []).map(k => (efetivas.find(e => e.chave === k) || {}).nome).filter(Boolean));
        renderFontes();
        semearDadosPadrao();
        renderDados();
    }

    return { aplicar, aplicarPadroes, sincronizarCampos };
}

import { padroesDe } from '../persistencia/padroes.js';
import { catalogoDados } from './dados-cartao.js';
import { semAcento } from '../nucleo/util/texto.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Itens automáticos da lista da seção Dados (state.dados) que nascem das camadas e do modelo: área de cada arquivo, centroide, município e dados padrão.
 * Entram na ordem dos campos do modelo; a ordem que o usuário der depois é respeitada.
 */

/** Item "área" do card 7 para o arquivo (uma vez só); o rótulo é o nome atribuído ao arquivo no card 3 */
export function inserirAreaDoArquivo(a) {
    if (state.dados.some(d => d.auto === 'area' && d.arqId === a.id)) return;
    const campo = ((state.modelo && state.modelo.campos) || []).find(c => c.origem === 'area');
    inserirNaOrdem({ auto: 'area', arqId: a.id, rotulo: (campo && campo.rotulo) || 'Área', bloco: (campo && campo.bloco) || 'dados' });
}

/** Tira da lista os itens de área cujo arquivo saiu da lista de camadas */
export function tirarAreasOrfas() {
    state.dados = state.dados.filter(d => d.auto !== 'area' || state.arquivos.some(a => a.id === d.arqId));
}

/** Posição do item entre os campos do modelo (`campos`): itens que o modelo não lista ficam no fim */
const ordemDoCampo = (d) => {
    const i = ((state.modelo && state.modelo.campos) || []).findIndex(c => (d.auto ? c.origem === d.auto : !c.origem && semAcento(c.rotulo) === semAcento(d.rotulo)));
    return i < 0 ? 1e6 : i;
};
/** Insere o item na lista da seção Dados na ordem dos campos do modelo (a ordem que o usuário der depois é respeitada) */
function inserirNaOrdem(item) {
    const o = ordemDoCampo(item), i = state.dados.findIndex(d => ordemDoCampo(d) > o);
    if (i < 0) state.dados.push(item); else state.dados.splice(i, 0, item);
}

/** O centroide (e o município, se o modelo o lista) entram na lista da seção Dados quando surge o primeiro documento; se o usuário os excluir, não voltam */
export function semearCentroide() {
    if (!state.doc) return;
    if (!state.doc.temCentroide) {   // principal de linhas ou pontos: sem centroide (volta a entrar se a principal voltar a ser de polígonos)
        if (state.dados.some(d => d.auto === 'centroide' || d.auto === 'municipio')) { state.dados = state.dados.filter(d => d.auto !== 'centroide' && d.auto !== 'municipio'); state.dadosAuto = { centroide: false, municipio: false }; }
        return;
    }
    const campos = (state.modelo && state.modelo.campos) || [];
    [['centroide', 'Centroide', true], ['municipio', 'Município', campos.some(c => c.origem === 'municipio')]].forEach(([auto, rotulo, quer]) => {
        if (!quer || state.dadosAuto[auto]) return;
        state.dadosAuto[auto] = true;
        if (state.dados.some(d => d.auto === auto)) return;
        const campo = campos.find(c => c.origem === auto);
        inserirNaOrdem({ auto, rotulo: (campo && campo.rotulo) || rotulo, bloco: (campo && campo.bloco) || 'dados' });
    });
}

/** Dados padrão (estrelas de Configurações > Dados): entram na lista da seção Dados sem valor, para o usuário preencher */
export function semearDadosPadrao() {
    const oficiais = state.dadosOficiais.filter(d => d.padrao).map(d => d.rotulo);
    const escolhidos = padroesDe('dados', oficiais);
    catalogoDados().filter(d => escolhidos.includes(d.chave)).forEach(d => {
        if (!state.dados.some(x => semAcento(x.rotulo) === semAcento(d.rotulo))) inserirNaOrdem({ rotulo: d.rotulo, valor: '', bloco: d.bloco });
    });
}

/** A área calculada de uma camada é o item de área da lista da seção Dados */
export const temArea = (c) => state.dados.some(d => d.auto === 'area' && d.arqId === c.id);
export function definirArea(c, ligado) {
    if (ligado) inserirAreaDoArquivo(c);
    else state.dados = state.dados.filter(d => !(d.auto === 'area' && d.arqId === c.id));
}

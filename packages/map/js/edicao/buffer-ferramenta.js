import { DISTANCIA_MAX, bufferMetros } from '../nucleo/edicao/buffer.js';
import { propriedadesDe } from '../nucleo/camadas-regras.js';
import { byId, fecharPeloFundo } from '#interface/componentes/dom.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { bus, camadaPorId, state } from '../nucleo/aplicativo-estado.js';

/**
 * Buffer de uma camada: o botão Buffer da caixa de ferramentas (a camada selecionada na lista; inativo sem camada vetorial
 * com feições) e o item do menu de contexto (a camada da feição tocada) pedem (bus 'pedir-buffer', camada), editada ou
 * não. A projeção do cálculo é a de Configurações > Cálculos (preferencias.medicao.buffer). A janela pede a distância em
 * metros e, na camada de linhas, o lado (Esquerda, Direita ou Ambos, no sentido em que cada linha foi desenhada; no ponto e
 * no polígono o campo não aparece); Apenas feições selecionadas limita à feição selecionada; OK calcula o buffer de cada feição (nucleo/edicao/buffer.js) e os põe numa camada nova de polígonos,
 * "<camada> (buffer)" (bus 'criar-camada-derivada'), com os atributos de cada feição e a distância na coluna distancia_m.
 * Devolve: nada (o aviso de sucesso é o do 'criar-camada-derivada').
 */
const CAMPO = { nome: 'distancia_m', tipo: 'numero' };

/** As feições de uma camada (na camada em edição, as do desenho) */
export function feicoesDaCamada(c) {
    const fs = state.editando === c.id ? (state.rascunho || []) : (c.feicoes || []);
    return fs.filter(f => f && f.geometry);
}

/** A feição selecionada da camada (state.feicaoAtual: a posição na lista ou, na camada em edição, o id no desenho), ou null */
function feicaoSelecionada(c) {
    const a = state.feicaoAtual;
    if (!a || a.camada !== c.id) return null;
    const f = state.editando === c.id ? (state.rascunho || []).find(x => x.id === a.chave) : (c.feicoes || [])[a.chave];
    return f && f.geometry ? f : null;
}

/** Caixa de marcar Apenas feições selecionadas das janelas do grupo Geo: preparar(camada), ao abrir a janela, a desmarca e só a deixa
 *  ativa com feição selecionada na camada; feicoes(camada) dá as que entram no cálculo */
export function apenasSelecionadas(caixa) {
    return {
        preparar(c) { caixa.checked = false; caixa.disabled = !feicaoSelecionada(c); },
        feicoes: (c) => (caixa.checked ? [feicaoSelecionada(c)].filter(Boolean) : feicoesDaCamada(c)),
    };
}

/** Janela de opções de uma ferramenta do grupo Geo (#<nome>-dialog, com #<nome>-selecionadas e #<nome>-ok): abrir(camada). OK chama
 *  confirmar(camada, feições) e fecha */
export function janelaDaCamada(nome, { aoAbrir = () => {}, confirmar }) {
    const dlg = byId(nome + '-dialog'), selecao = apenasSelecionadas(byId(nome + '-selecionadas'));
    let pedida = null;
    dlg.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => dlg.close()));
    fecharPeloFundo(dlg);
    byId(nome + '-ok').addEventListener('click', () => {
        dlg.close();
        if (pedida) confirmar(pedida, selecao.feicoes(pedida));
        pedida = null;
    });
    return (camada) => {
        if (!camada || !feicoesDaCamada(camada).length) return;
        pedida = camada;
        selecao.preparar(camada);
        aoAbrir();
        dlg.showModal();
    };
}

/** A camada selecionada na lista, se vetorial e com feições (de um dos tipos aceitos), ou null */
export function camadaEscolhida(tipos) {
    const c = camadaPorId(state.selecionada);
    return c && tipos.includes(c.tipo) && feicoesDaCamada(c).length ? c : null;
}

/** Liga o botão à camada selecionada: ativo só com ela */
export function ligarBotao(botao, tipos, pedido) {
    const estado = () => { botao.disabled = !camadaEscolhida(tipos); };
    ['selecionada', 'rascunho', 'edicao', 'camadas'].forEach(ev => bus.on(ev, estado));
    estado();
    botao.addEventListener('click', () => { const c = camadaEscolhida(tipos); if (c) bus.emit(pedido, c); });
}

export function iniciarBuffer() {
    const dlg = byId('buffer-dialog'), campo = byId('buffer-distancia'), erro = byId('buffer-erro'), lados = byId('buffer-lados'), selecao = apenasSelecionadas(byId('buffer-selecionadas'));
    let pedido = null;   // a camada
    ligarBotao(byId('ferr-buffer'), ['poligono', 'linha', 'ponto'], 'pedir-buffer');
    dlg.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => dlg.close()));
    fecharPeloFundo(dlg);
    bus.on('pedir-buffer', (camada) => {
        if (!camada || !feicoesDaCamada(camada).length) return;
        pedido = camada;
        definirFeedback(erro, '');
        lados.hidden = byId('buffer-lados-nota').hidden = camada.tipo !== 'linha';
        selecao.preparar(camada);
        dlg.showModal();
        campo.focus();
        campo.select();
    });
    byId('buffer-ok').addEventListener('click', () => {
        if (!pedido) { dlg.close(); return; }
        const d = campo.value === '' ? NaN : Number(campo.value);
        const escolha = state.preferencias.medicao && state.preferencias.medicao.buffer;
        const lado = pedido.tipo === 'linha' ? lados.querySelector('input:checked').value : 'ambos';
        let feicoes;
        try {
            feicoes = selecao.feicoes(pedido).map(f => ({ type: 'Feature', geometry: bufferMetros(f.geometry, d, escolha, lado), properties: { ...propriedadesDe(f), distancia_m: d } }));
        } catch (err) { definirFeedback(erro, err.message); return; }
        dlg.close();
        const campos = [...(pedido.campos || []).filter(k => k.nome !== CAMPO.nome), CAMPO];
        bus.emit('criar-camada-derivada', { origem: pedido, sufixo: 'buffer', tipo: 'poligono', campos, feicoes });
        pedido = null;
    });
    campo.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); byId('buffer-ok').click(); } });
    campo.max = String(DISTANCIA_MAX);
}

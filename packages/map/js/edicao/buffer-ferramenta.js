import { DISTANCIA_MAX, bufferMetros } from '../nucleo/edicao/buffer.js';
import { byId, fecharPeloFundo } from '#interface/componentes/dom.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { bus, camadaPorId, state } from '../nucleo/aplicativo-estado.js';

/**
 * Buffer de uma feição: o botão Buffer da caixa de ferramentas (a feição escolhida: Selecionar no mapa ou uma linha da
 * tabela; inativo sem ela) e o item do menu de contexto pedem (bus 'pedir-buffer', camada, feição), em qualquer camada
 * vetorial, editada ou não. A projeção do cálculo é a de Configurações > Medições (preferencias.medicao.buffer). A janela pede a distância em metros; OK calcula o buffer
 * (nucleo/edicao/buffer.js) e o põe na camada de polígonos BUFFERS (bus 'criar-camada'; criada na primeira vez), com o
 * nome da feição de origem e a distância na coluna distancia_m.
 * Devolve: nada (o aviso de sucesso é o do 'criar-camada').
 */
export const BUFFERS = 'Buffers';
const CAMPOS = [{ nome: 'distancia_m', tipo: 'numero' }];

/** A feição escolhida e a camada dela, ou null (na camada em edição, a do desenho) */
function escolhida() {
    const a = state.feicaoAtual;
    const c = a && camadaPorId(a.camada);
    if (!c) return null;
    const f = state.editando === c.id ? (state.rascunho || []).find(x => x.id === a.chave) : c.feicoes[a.chave];
    return f && f.geometry ? { camada: c, feicao: f } : null;
}

export function iniciarBuffer() {
    const dlg = byId('buffer-dialog'), campo = byId('buffer-distancia'), erro = byId('buffer-erro');
    let pedido = null;   // { camada, feicao }
    const botao = byId('ferr-buffer');
    const estado = () => {
        const e = escolhida();
        botao.disabled = !e;
        botao.title = e ? `Buffer: área a uma distância (em metros) em volta de "${e.feicao.properties?.nome || 'feição escolhida'}"`
            : 'Buffer: escolha uma feição (Selecionar ou uma linha da tabela) para criar a área em volta dela';
    };
    ['feicao-atual', 'rascunho', 'edicao', 'camadas'].forEach(ev => bus.on(ev, estado));
    estado();
    botao.addEventListener('click', () => { const e = escolhida(); if (e) bus.emit('pedir-buffer', e.camada, e.feicao); });
    dlg.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => dlg.close()));
    fecharPeloFundo(dlg);
    bus.on('pedir-buffer', (camada, feicao) => {
        if (!camada || !feicao || !feicao.geometry) return;
        pedido = { camada, feicao };
        definirFeedback(erro, '');
        dlg.showModal();
        campo.focus();
        campo.select();
    });
    byId('buffer-ok').addEventListener('click', () => {
        if (!pedido) { dlg.close(); return; }
        const d = campo.value === '' ? NaN : Number(campo.value);
        let geometria;
        try { geometria = bufferMetros(pedido.feicao.geometry, d, state.preferencias.medicao && state.preferencias.medicao.buffer); }
        catch (err) { definirFeedback(erro, err.message); return; }
        dlg.close();
        const origem = pedido.feicao.properties?.nome || pedido.camada.nome;
        const texto = String(d).replace('.', ',');
        bus.emit('criar-camada', { nome: BUFFERS, tipo: 'poligono', campos: CAMPOS,
            feicao: { type: 'Feature', geometry: geometria, properties: { nome: `Buffer de ${texto} m: ${origem}`, observacao: '', distancia_m: d } } });
        pedido = null;
    });
    campo.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); byId('buffer-ok').click(); } });
    campo.max = String(DISTANCIA_MAX);
}

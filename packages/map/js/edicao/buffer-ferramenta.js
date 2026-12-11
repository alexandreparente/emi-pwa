import { DISTANCIA_MAX, bufferMetros } from '../nucleo/edicao/buffer.js';
import { byId, fecharPeloFundo } from '#interface/componentes/dom.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { bus } from '../nucleo/aplicativo-estado.js';

/**
 * Buffer de uma feição: o botão Buffer da tabela de atributos e o item do menu de contexto pedem (bus 'pedir-buffer',
 * camada, feição), em qualquer camada vetorial, editada ou não. A janela pede a distância em metros; OK calcula o buffer
 * (nucleo/edicao/buffer.js) e o põe na camada de polígonos BUFFERS (bus 'criar-camada'; criada na primeira vez), com o
 * nome da feição de origem e a distância na coluna distancia_m.
 * Devolve: nada (o aviso de sucesso é o do 'criar-camada').
 */
export const BUFFERS = 'Buffers';
const CAMPOS = [{ nome: 'distancia_m', tipo: 'numero' }];

export function iniciarBuffer() {
    const dlg = byId('buffer-dialog'), campo = byId('buffer-distancia'), erro = byId('buffer-erro');
    let pedido = null;   // { camada, feicao }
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
        try { geometria = bufferMetros(pedido.feicao.geometry, d); }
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

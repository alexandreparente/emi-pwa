import { carregarPreferencias, salvarPreferencias } from '../persistencia/preferencias.js';
import { carregarEscalasPadrao } from '../catalogos/escalas-numericas.js';
import { sanitizeEscalas } from '../nucleo/geo/scale.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { itemLista } from '#modulos/editores/configuracoes/item-lista.js';
import { formatNumberPt } from '#nucleo/geo/coordenadas-formato.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Configurações > Geral e Escalas:
 * - Geral, impressão: reamostragem e compressão das imagens do mapa (state.reamostragem, state.compressao);
 * - Geral, dicas: Habilitar dicas (state.dicas, padrão desligado; lido pelo tooltip em main.js);
 * - Escalas: lista de denominadores (state.escalas), editável. As do aplicativo (itens/escalas/numericas.json) são fixas; as do usuário são acrescentadas e gravadas.
 * Tudo persiste entre sessões (js/persistencia/preferencias.js).
 */

export async function initGeral(onChange) {
    const oficiais = await carregarEscalasPadrao();
    let proprias = []; // escalas acrescentadas pelo usuário (é o que se grava)

    const guardar = async () => {
        try { await salvarPreferencias({ reamostragem: state.reamostragem, compressao: state.compressao, dicas: state.dicas, escalas: proprias }); }
        catch (err) { showToast('Não foi possível salvar a preferência (' + err.message + ').', 5000, 'erro'); }
    };
    const msg = (t, erro) => definirFeedback($('settings-escala-msg'), t || '', erro ? 'erro' : 'sucesso');

    function atualizar() {
        proprias = sanitizeEscalas(proprias).filter(e => !oficiais.includes(e));
        state.escalas = sanitizeEscalas([...oficiais, ...proprias]);
        if (state.escala && !state.escalas.includes(state.escala)) state.escala = 0;
        $('settings-escala-count').textContent = 'Escalas (' + state.escalas.length + ')';
        $('settings-escala-list').replaceChildren(...state.escalas.map(e => {
            const rotulo = '1:' + formatNumberPt(e);
            return itemLista({ texto: rotulo, tituloRemover: 'Remover ' + rotulo, aoRemover: oficiais.includes(e) ? null : () => { proprias = proprias.filter(x => x !== e); msg(''); atualizar(); onChange(); guardar(); } });
        }));
    }

    $('pref-reamostragem').addEventListener('change', () => { state.reamostragem = $('pref-reamostragem').value; onChange(); guardar(); });
    $('pref-compressao').addEventListener('change', () => { state.compressao = $('pref-compressao').value; onChange(); guardar(); });
    $('pref-dicas').addEventListener('change', () => { state.dicas = $('pref-dicas').checked; guardar(); });

    const adicionar = () => {
        const txt = $('settings-escala-nova').value.replace(/[.\s]/g, '').replace(/^1:/, '');
        const n = Number(txt);
        if (!/^\d+$/.test(txt) || !(n > 0)) return msg('Informe um denominador inteiro positivo (ex.: 15000).', true);
        if (state.escalas.includes(n)) return msg('Essa escala já está na lista.', true);
        msg(''); $('settings-escala-nova').value = '';
        proprias.push(n); atualizar(); onChange(); guardar();
    };
    $('settings-escala-add').addEventListener('click', adicionar);
    $('settings-escala-nova').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } });

    const p = await carregarPreferencias(m => showToast(m, 5000, 'erro'));
    state.reamostragem = p.reamostragem; state.compressao = p.compressao; state.dicas = p.dicas; proprias = p.escalas;
    $('pref-dicas').checked = state.dicas;
    $('pref-reamostragem').value = state.reamostragem; refreshSelect($('pref-reamostragem'));
    $('pref-compressao').value = state.compressao; refreshSelect($('pref-compressao'));
    atualizar();
    onChange();
}

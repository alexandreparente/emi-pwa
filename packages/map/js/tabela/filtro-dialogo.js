import { colunasDe } from '../nucleo/camadas-regras.js';
import { REGRAS_NUMERO, REGRAS_TEXTO, CONDICOES, filtroAtivo, novaRegra, textoRegra } from '../nucleo/filtro-regras.js';
import { byId, fecharPeloFundo } from '#interface/componentes/dom.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { refreshSelect, sincronizarSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { desenharLista } from '#modulos/editores/configuracoes/item-lista.js';
import { bus } from '../nucleo/aplicativo-estado.js';

/**
 * Janela Filtro da tabela de atributos (#filtro-dialog; regras em nucleo/filtro-regras.js): o switch Filtro ligado (inativo
 * sem regras; liga sozinho com a primeira regra; desligado, as regras ficam guardadas e não valem); Coluna, Regra e Valor
 * (Coluna e Regra em select; as regras conforme o tipo da coluna; "vazio" sem valor); abaixo, a Condição (E ou OU, que liga
 * a regra nova à anterior; inativa sem regras) e Adicionar; a lista das regras (a lista padrão dos apps, desenharLista), na ordem
 * em que valem, cada uma com Subir, Descer e a lixeira (apagar a última desliga o filtro; a condição muda de lugar com a regra). Cada mudança vale na hora (bus 'filtro-camada': mapa, tabela, lista de camadas).
 *   const filtro = criarDialogoFiltro(notify);  filtro.abrir(camada)
 */
export function criarDialogoFiltro() {
    const dlg = byId('filtro-dialog'), ligado = byId('filtro-ligado'), selColuna = byId('filtro-coluna'), selRegra = byId('filtro-regra');
    const valor = byId('filtro-valor'), ou = byId('filtro-ou'), bAdicionar = byId('filtro-adicionar'), erro = byId('filtro-erro'), lista = byId('filtro-lista');
    let camada = null;

    dlg.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => dlg.close()));
    fecharPeloFundo(dlg);

    const colunas = () => colunasDe(camada);
    const filtro = () => camada.filtro || { ligado: false, regras: [] };
    const tipoColuna = () => (colunas().find(c => c.nome === selColuna.value) || {}).tipo || 'texto';
    const aplicar = (f) => bus.emit('filtro-camada', camada.id, f);

    function opcoes(sel, pares) {
        const antes = sel.value;
        sel.replaceChildren(...pares.map(([v, t]) => new Option(t, v)));
        if (pares.some(([v]) => v === antes)) sel.value = antes;
        refreshSelect(sel);
        sincronizarSelect(sel);
    }

    function mostrarRegras() {
        opcoes(selRegra, Object.entries(tipoColuna() === 'numero' ? REGRAS_NUMERO : REGRAS_TEXTO));
        mostrarValor();
    }

    function mostrarValor() {
        const vazio = selRegra.value === 'vazio';
        valor.disabled = vazio;
        if (vazio) valor.value = '';
        valor.inputMode = tipoColuna() === 'numero' ? 'decimal' : 'text';
        valor.placeholder = vazio ? '' : tipoColuna() === 'numero' ? 'número' : 'texto';
    }

    function mostrarLista() {
        const f = filtro(), cols = colunas();
        ligado.checked = filtroAtivo(camada);
        ligado.disabled = !f.regras.length;
        ou.disabled = !f.regras.length;
        if (!f.regras.length) ou.checked = false;
        // a lista padrão dos apps (Configurações): cada regra com Subir, Descer e a lixeira; a condição vai junto com a regra
        const trocar = (i, k) => { const regras = [...f.regras]; [regras[i], regras[k]] = [regras[k], regras[i]]; aplicar({ ...f, regras }); mostrarLista(); };
        desenharLista({
            lista: 'filtro-lista', contador: 'filtro-contagem', rotulo: 'Regras',
            vazio: 'Nenhuma regra. Escolha a coluna, a regra e o valor e toque em Adicionar.',
            itens: f.regras.map((r, i) => ({
                texto: (i > 0 ? CONDICOES[r.condicao] + ' ' : '') + textoRegra(r, cols),
                tituloRemover: 'Apagar a regra',
                aoRemover: () => {
                    const regras = f.regras.filter((_, k) => k !== i);
                    aplicar({ ligado: f.ligado && regras.length > 0, regras });
                    mostrarLista();
                },
                mover: { subir: i > 0 ? () => trocar(i, i - 1) : null, descer: i < f.regras.length - 1 ? () => trocar(i, i + 1) : null },
            })),
        });
    }

    function adicionar() {
        try {
            const f = filtro(), r = novaRegra(selColuna.value, tipoColuna(), selRegra.value, valor.value, ou.checked ? 'ou' : 'e');
            erro.hidden = true;
            aplicar({ ligado: f.regras.length ? f.ligado : true, regras: [...f.regras, r] });   // a primeira regra liga o filtro
            valor.value = '';
            mostrarLista();
            valor.focus();
        } catch (e) { definirFeedback(erro, e.message); }
    }

    selColuna.addEventListener('change', mostrarRegras);
    selRegra.addEventListener('change', mostrarValor);
    bAdicionar.addEventListener('click', adicionar);
    valor.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } });
    ligado.addEventListener('change', () => { aplicar({ ...filtro(), ligado: ligado.checked }); mostrarLista(); });

    function abrir(c) {
        camada = c;
        byId('filtro-titulo').textContent = `Filtro: ${c.nome}`;
        opcoes(selColuna, colunas().map(x => [x.nome, x.rotulo]));
        mostrarRegras();
        valor.value = '';
        erro.hidden = true;
        mostrarLista();
        dlg.showModal();
    }

    return { abrir };
}

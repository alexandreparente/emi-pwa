import { iniciarJanela } from '../../editores/configuracoes/janela.js';
import { byId } from '../../../componentes/dom.js';
import { carregarPreferencias, salvarPreferencias } from '../../persistencia/preferencias.js';
import { ROTULOS } from '../../nucleo/rotulos.js';
import { MEDICAO_PADRAO, definicaoProjecao } from '../../nucleo/geo/medicao.js';
import { sincronizarSelect } from '../../../componentes/govbr-ds-mod/select/select.js';
import { bus, state } from '../../nucleo/estado.js';

/**
 * Configurações do EMIMap: a janela (editores/configuracoes/janela.js), as preferências da aba Geral (formato das
 * coordenadas e unidades da área e do comprimento), a aba Medições (método e projeção da área e do comprimento, em
 * preferencias.medicao; a projeção só aparece no método plano e a definição só em "Outra", conferida pelo proj4) e as
 * caixas da aba Rótulos (rot-<tipo>-<opção>, em preferencias.rotulos),
 * lidas ao abrir e gravadas a cada mudança; avisa pelo bus ('preferencias').
 * Recebe: notify(texto) para avisos de leitura. Devolve: nada.
 */
const CAMPOS = { coordenadas: 'pref-coordenadas', area: 'pref-area', comprimento: 'pref-comprimento' };

export async function iniciarConfiguracoes(notify) {
    iniciarJanela({ dialogo: 'settings-dialog', abrir: 'settings-btn', fechar: 'settings-close', abas: ['geral', 'medicoes', 'rotulos'] });
    state.preferencias = await carregarPreferencias(notify);
    const mudar = (p) => {
        state.preferencias = p;
        salvarPreferencias(p).catch(e => notify('Não foi possível guardar a preferência (' + e.message + ').'));
        bus.emit('preferencias', p);
    };
    for (const [chave, id] of Object.entries(CAMPOS)) {
        const campo = byId(id);
        campo.value = state.preferencias[chave];
        campo.dispatchEvent(new Event('change'));   // o br-select mostra o valor lido
        campo.addEventListener('change', () => {
            if (state.preferencias[chave] === campo.value) return;
            mudar({ ...state.preferencias, [chave]: campo.value });
        });
    }
    iniciarMedicoes(mudar);
    for (const [tipo, opcoes] of Object.entries(ROTULOS)) {
        for (const opcao of Object.keys(opcoes)) {
            const caixa = byId(`rot-${tipo}-${opcao}`);
            caixa.checked = state.preferencias.rotulos[tipo][opcao];
            caixa.addEventListener('change', () => {
                const r = state.preferencias.rotulos;
                mudar({ ...state.preferencias, rotulos: { ...r, [tipo]: { ...r[tipo], [opcao]: caixa.checked } } });
            });
        }
    }
}

/** Aba Medições: lê a escolha guardada, mostra a projeção só no método plano e a definição só em "Outra"; grava a cada
 * mudança válida (a definição, ao sair do campo, se o proj4 a aceita; senão, o motivo fica abaixo do campo) */
function iniciarMedicoes(mudar) {
    const QUAIS = ['area', 'comprimento'];
    const el = (qual, parte) => byId(`med-${qual}-${parte}`);
    function mostrar(qual) {
        const e = state.preferencias.medicao[qual];
        el(qual, 'metodo').value = e.metodo;
        el(qual, 'projecao').value = e.projecao;
        el(qual, 'def').value = e.def;
        sincronizarSelect(el(qual, 'metodo'));
        sincronizarSelect(el(qual, 'projecao'));
        visibilidade(qual);
    }
    function visibilidade(qual) {
        const plano = el(qual, 'metodo').value === 'plano';
        el(qual, 'projecao-campo').hidden = !plano;
        el(qual, 'def-campo').hidden = !plano || el(qual, 'projecao').value !== 'outra';
        if (el(qual, 'def-campo').hidden) el(qual, 'msg').textContent = '';
    }
    function gravar(qual) {
        visibilidade(qual);
        const e = { metodo: el(qual, 'metodo').value, projecao: el(qual, 'projecao').value, def: el(qual, 'def').value.trim() };
        if (e.metodo === 'plano' && e.projecao === 'outra') {
            if (!e.def) { el(qual, 'msg').textContent = 'Informe o código EPSG ou a definição proj4.'; return; }
            try { definicaoProjecao(e.def); el(qual, 'msg').textContent = ''; }
            catch (erro) { el(qual, 'msg').textContent = erro.message; return; }
        }
        const atual = state.preferencias.medicao;
        if (JSON.stringify(atual[qual]) === JSON.stringify(e)) return;
        mudar({ ...state.preferencias, medicao: { ...atual, [qual]: e } });
    }
    QUAIS.forEach(qual => {
        mostrar(qual);
        ['metodo', 'projecao'].forEach(p => el(qual, p).addEventListener('change', () => gravar(qual)));
        el(qual, 'def').addEventListener('change', () => gravar(qual));
    });
    byId('med-restaurar').addEventListener('click', () => {
        mudar({ ...state.preferencias, medicao: { area: { ...MEDICAO_PADRAO.area }, comprimento: { ...MEDICAO_PADRAO.comprimento } } });
        QUAIS.forEach(mostrar);
    });
}

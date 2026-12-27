import { colunasDe, valorColuna } from '../nucleo/camadas-regras.js';
import { medir } from '../nucleo/geo/feicoes.js';
import { textoArea, textoDistancia } from '../nucleo/geo/textos.js';
import { byId, criar } from '#interface/componentes/dom.js';
import { bus, camadaVetorial, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Identificar feição (botão ao lado do da tabela; a tabela liga e desliga o painel): os campos da feição escolhida
 * (state.feicaoAtual, no mapa ou na tabela) numa coluna, como o Identificar feições do QGIS: uma linha por campo, o nome à
 * esquerda e o valor à direita (Nome, Observação, as colunas do arquivo e as criadas) e, só para ler, as medidas (área e
 * perímetro do polígono, comprimento da linha, pelo método das Configurações).
 * Botão Editar: o mesmo da tabela e da caixa de ferramentas (liga e desliga a edição da camada selecionada, bus 'pedir-edicao').
 * Com a camada em edição, os valores da feição escolhida são campos; cada um entra ao sair dele (bus 'atributos'), como na tabela.
 * Ao terminar a edição, a feição continua escolhida (edicao/edicao-camada.js).
 * Recebe: notify(texto). Devolve: { mostrar(sim) }.
 */
const texto = (col, v) => (v === undefined || v === null ? '' : col.tipo === 'numero' && typeof v === 'number' ? String(v).replace('.', ',') : String(v));

export function iniciarIdentificar(notify) {
    const painel = byId('identificar'), titulo = byId('identificar-titulo'), vazio = byId('identificar-vazio');
    const quadro = byId('identificar-quadro'), corpo = byId('identificar-corpo'), bEditar = byId('identificar-editar');
    let aberto = false;
    let vista = '';                // camada, feição, modo e linhas do que está montado

    /** A feição escolhida: { c, f, numero } (null: nenhuma, ou de camada de imagem) */
    function escolhida() {
        const a = state.feicaoAtual, c = a && camadaVetorial(a.camada);
        if (!c) return null;
        const lista = state.editando === c.id ? state.rascunho : c.feicoes;
        const i = state.editando === c.id ? lista.findIndex(f => f.id === a.chave) : typeof a.chave === 'number' ? a.chave : -1;
        return lista[i] ? { c, f: lista[i], numero: i + 1 } : null;
    }

    function linha(rotulo, valor, classe, dica) {
        const tr = criar('tr', classe);
        const th = criar('th', null, rotulo);
        th.scope = 'row';
        if (dica) th.title = dica;
        const td = criar('td');
        if (valor instanceof Node) td.append(valor); else td.textContent = valor;
        tr.append(th, td);
        return tr;
    }

    /** Campo de um valor: entra ao sair dele (change); número inválido avisa e volta ao anterior */
    function campo(col, valor) {
        const ent = criar('input', 'tabela-campo');
        ent.type = 'text';
        ent.value = texto(col, valor);
        if (col.tipo === 'numero') ent.inputMode = 'decimal';
        ent.dataset.coluna = col.nome;
        ent.setAttribute('aria-label', col.rotulo);
        ent.addEventListener('keydown', (e) => { if (e.key === 'Enter') ent.blur(); });
        const { camada, chave } = state.feicaoAtual;   // a feição do campo: a escolhida pode já ser outra quando ele entra
        ent.addEventListener('change', () => {
            if (state.editando !== camada) return;
            try { bus.emit('atributos', chave, { [col.nome]: valorColuna(col.tipo, ent.value) }); }
            catch (err) { notify(err.message, 'erro'); const x = escolhida(); ent.value = x ? texto(col, (x.f.properties || {})[col.nome]) : ''; }
        });
        return ent;
    }

    /** Editar segue a camada selecionada, como o da tabela (com ou sem feição escolhida) */
    function botao() {
        const c = camadaVetorial(state.selecionada), sim = !!c && state.editando === c.id, consulta = !!c && !!c.consulta;
        bEditar.disabled = !c || consulta;
        bEditar.classList.toggle('ativa', sim);
        bEditar.setAttribute('aria-pressed', String(sim));
        bEditar.title = consulta ? 'Apenas consulta' : 'Editar camada';
        bEditar.toggleAttribute('data-dica-sempre', consulta);
    }

    /** Linhas calculadas, só para ler: [rótulo, valor, dica] */
    function calculadas(f) {
        const pref = state.preferencias, med = medidor(), m = medir(f.geometry, med), so = (o, d) => `Calculada, só leitura: ${o} ${d}`;
        const linhas = [];
        if (m.tipo === 'poligono') {
            linhas.push(['Área', textoArea(m.areaM2, pref.area, false, pref.casas.area), so('área', med.descricao.area)]);
            linhas.push(['Perímetro', textoDistancia(m.perimetroM, pref.comprimento, pref.casas.comprimento), so('perímetro', med.descricao.comprimento)]);
        }
        if (m.tipo === 'linha') linhas.push(['Comprimento', textoDistancia(m.comprimentoM, pref.comprimento, pref.casas.comprimento), so('comprimento', med.descricao.comprimento)]);
        return linhas;
    }

    /** Monta o painel; com a mesma feição em campos, só põe os valores em dia (não perde o foco nem o que se digita) */
    function atualizar() {
        if (!aberto) return;
        botao();
        const x = escolhida();
        vazio.hidden = !!x;
        quadro.hidden = !x;
        if (!x) { vista = ''; titulo.textContent = 'Identificar feição'; corpo.replaceChildren(); return; }
        titulo.textContent = `${x.c.nome}: feição ${x.numero}`;
        const editando = state.editando === x.c.id, cols = colunasDe(x.c), calc = calculadas(x.f), p = x.f.properties || {};
        const v = JSON.stringify([x.c.id, state.feicaoAtual.chave, editando, cols, calc.map(([rotulo, , dica]) => rotulo + dica)]);
        if (editando && v === vista) {
            corpo.querySelectorAll('.tabela-campo').forEach((e, i) => { if (e !== document.activeElement) e.value = texto(cols[i], p[cols[i].nome]); });
            corpo.querySelectorAll('.identificar-calculada td').forEach((td, i) => { td.textContent = calc[i][1]; });
            return;
        }
        // um campo ainda aberto entra antes de sair da tela (outra feição escolhida no mapa)
        if (corpo.contains(document.activeElement)) { document.activeElement.blur(); atualizar(); return; }
        vista = v;
        corpo.replaceChildren(
            ...cols.map(col => linha(col.rotulo, editando ? campo(col, p[col.nome]) : texto(col, p[col.nome]), 'identificar-campo', col.tipo === 'numero' ? 'Número' : 'Texto')),
            ...calc.map(([rotulo, valor, dica]) => linha(rotulo, valor, 'identificar-calculada', dica)));
    }

    bEditar.addEventListener('click', () => { if (camadaVetorial(state.selecionada)) bus.emit('pedir-edicao', state.selecionada); });
    ['edicao', 'selecionada', 'feicao-atual', 'rascunho', 'camadas', 'preferencias'].forEach(ev => bus.on(ev, atualizar));

    return {
        mostrar(sim) {
            aberto = sim;
            painel.hidden = !sim;
            if (!sim) { corpo.replaceChildren(); vista = ''; return; }
            atualizar();
        },
    };
}

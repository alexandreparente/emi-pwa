import { colunasDe, valorColuna } from '../nucleo/camadas-regras.js';
import { medir } from '../nucleo/geo/feicoes.js';
import { textoArea, textoDistancia } from '../nucleo/geo/textos.js';
import { byId, criar } from '#interface/componentes/dom.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { bus, camadaVetorial, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Identificar feição (botão ao lado do da tabela; a tabela liga e desliga o painel): os campos da feição escolhida
 * (state.feicaoAtual, no mapa ou na tabela) numa coluna, como o Identificar feições do QGIS: uma linha por campo, o nome à
 * esquerda e o valor à direita (Nome, Observação, as colunas do arquivo e as criadas) e, só para ler, as medidas (área e
 * perímetro do polígono, comprimento da linha, pelo método das Configurações).
 * Botão Editar/Salvar, com a mesma regra da tabela (só a camada em edição muda atributos):
 *  - Editar: se a camada da feição não está em edição, liga a edição dela (bus 'pedir-edicao'); os valores viram campos.
 *  - Salvar: grava os valores na feição (bus 'atributos'; número inválido avisa e não grava) e salva a camada (bus
 *    'salvar-edicao', o mesmo Salvar da caixa de ferramentas). Se foi o Editar daqui que ligou a edição, ela termina; senão a
 *    camada continua em edição. Volta à leitura, com a mesma feição.
 * Recebe: notify(texto). Devolve: { mostrar(sim) }.
 */
const texto = (col, v) => (v === undefined || v === null ? '' : col.tipo === 'numero' && typeof v === 'number' ? String(v).replace('.', ',') : String(v));

export function iniciarIdentificar(notify) {
    const painel = byId('identificar'), titulo = byId('identificar-titulo'), vazio = byId('identificar-vazio');
    const quadro = byId('identificar-quadro'), corpo = byId('identificar-corpo'), bEditar = byId('identificar-editar');
    let aberto = false;
    let editando = false;          // valores em campos
    let pedida = null;             // camada cuja edição o Editar pediu (espera o 'edicao')
    let ligouEdicao = null;        // camada cuja edição o Editar daqui ligou (termina ao salvar)
    let vista = '';                // camada, feição e modo do que está montado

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

    function campo(col, valor) {
        const ent = criar('input', 'tabela-campo');
        ent.type = 'text';
        ent.value = texto(col, valor);
        if (col.tipo === 'numero') ent.inputMode = 'decimal';
        ent.dataset.coluna = col.nome;
        ent.setAttribute('aria-label', col.rotulo);
        ent.addEventListener('keydown', (e) => { if (e.key === 'Enter') bEditar.click(); });
        return ent;
    }

    function botao(x) {
        bEditar.disabled = !x;
        bEditar.classList.toggle('pendente', editando);
        bEditar.setAttribute('aria-label', editando ? 'Salvar' : 'Editar');
        bEditar.title = editando ? 'Salvar os campos da feição' : x && state.editando !== x.c.id ? `Editar os campos (liga a edição de "${x.c.nome}")` : 'Editar os campos da feição';
        bEditar.innerHTML = iconeHtml(editando ? 'floppy-disk' : 'edit');
    }

    /** Monta o painel; com os campos abertos, não refaz a mesma feição (não perde o que se digita) */
    function atualizar() {
        if (!aberto) return;
        const x = escolhida();
        const v = x ? `${x.c.id}|${state.feicaoAtual.chave}|${editando}` : '';
        if (editando && v === vista && corpo.querySelector('.tabela-campo')) return;
        vista = v;
        vazio.hidden = !!x;
        quadro.hidden = !x;
        botao(x);
        if (!x) { titulo.textContent = 'Identificar feição'; corpo.replaceChildren(); return; }
        titulo.textContent = `${x.c.nome}: feição ${x.numero}`;
        const p = x.f.properties || {}, pref = state.preferencias, med = medidor();
        const linhas = colunasDe(x.c).map(col => linha(col.rotulo, editando ? campo(col, p[col.nome]) : texto(col, p[col.nome]), 'identificar-campo', col.tipo === 'numero' ? 'Número' : 'Texto'));
        const m = medir(x.f.geometry, med), so = (o, d) => `Calculada, só leitura: ${o} ${d}`;
        if (m.tipo === 'poligono') {
            linhas.push(linha('Área', textoArea(m.areaM2, pref.area, false), 'identificar-calculada', so('área', med.descricao.area)));
            linhas.push(linha('Perímetro', textoDistancia(m.perimetroM, pref.comprimento), 'identificar-calculada', so('perímetro', med.descricao.comprimento)));
        }
        if (m.tipo === 'linha') linhas.push(linha('Comprimento', textoDistancia(m.comprimentoM, pref.comprimento), 'identificar-calculada', so('comprimento', med.descricao.comprimento)));
        corpo.replaceChildren(...linhas);
    }

    function editar(x) {
        if (state.editando === x.c.id) { editando = true; atualizar(); corpo.querySelector('.tabela-campo')?.focus(); return; }
        pedida = x.c.id;
        bus.emit('pedir-edicao', x.c.id);   // pode perguntar se salva outra camada em edição; a resposta chega no 'edicao'
    }

    function salvar(x) {
        if (state.editando !== x.c.id) { editando = false; atualizar(); return; }
        const props = {};
        try { corpo.querySelectorAll('.tabela-campo').forEach(e => { const col = colunasDe(x.c).find(k => k.nome === e.dataset.coluna); props[col.nome] = valorColuna(col.tipo, e.value); }); }
        catch (err) { notify(err.message, 'erro'); return; }
        const camada = x.c.id, chave = x.f.id;
        bus.emit('atributos', chave, props);
        bus.emit('salvar-edicao');
        editando = false;
        if (ligouEdicao === camada && !state.pendente) {
            const i = state.rascunho.findIndex(f => f.id === chave);
            ligouEdicao = null;
            bus.emit('encerrar-edicao');
            state.feicaoAtual = i >= 0 ? { camada, chave: i } : null;   // fora da edição, a feição é a posição na camada
        } else if (state.editando === camada) state.feicaoAtual = { camada, chave };   // o Salvar tira a seleção do desenho
        bus.emit('feicao-atual', state.feicaoAtual);
        atualizar();
    }

    bEditar.addEventListener('click', () => {
        const x = escolhida();
        if (!x) return;
        if (editando) salvar(x); else editar(x);
    });
    bus.on('edicao', (id) => {
        if (pedida && id === pedida) { editando = true; ligouEdicao = id; }
        else if (!id || (ligouEdicao && id !== ligouEdicao)) { editando = false; ligouEdicao = null; }
        pedida = null;
        atualizar();
    });
    ['feicao-atual', 'rascunho', 'camadas', 'preferencias'].forEach(ev => bus.on(ev, atualizar));

    return {
        mostrar(sim) {
            aberto = sim;
            painel.hidden = !sim;
            if (!sim) { editando = false; corpo.replaceChildren(); vista = ''; return; }
            atualizar();
        },
    };
}

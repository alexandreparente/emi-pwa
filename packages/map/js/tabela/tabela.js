import { ROTULO_TIPO, TIPOS, colunasDe, nomeColuna, valorColuna } from '../nucleo/camadas-regras.js';
import { medir } from '../nucleo/geo/feicoes.js';
import { textoArea, textoDistancia } from '../nucleo/geo/textos.js';
import { byId, criar, fecharPeloFundo } from '#interface/componentes/dom.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { perguntar } from '#interface/componentes/govbr-ds-mod/pergunta/pergunta.js';
import { bus, camadaPorId, camadaVetorial, definirFerramenta, medidor, state } from '../nucleo/aplicativo-estado.js';
import { iniciarIdentificar } from './identificar.js';

/**
 * Tabela de atributos, no card 1 abaixo da lista de camadas. Dois botões de alternância, fixos, um exclui o outro:
 *  - Tabela de atributos: ligado (azul cheio), mostra a tabela da camada selecionada na lista e a troca quando a seleção muda;
 *    desligado, a tabela some. Sem camada vetorial selecionada (nenhuma, imagem ou trilha) fica inativo, como os de rótulo.
 *  - Identificar feição: mostra, no mesmo lugar, os campos da feição escolhida (./identificar.js). Inativo e desligado,
 *    como o da tabela, sem camada vetorial selecionada.
 * Enquanto os dois estão inativos, uma dica abaixo da lista diz o que falta (#tabela-dica).
 * Desligada, nada da tabela é montado nem calculado.
 * Uma linha por feição: nº, nome, observação, as colunas criadas e, só para ler, as medidas (área e perímetro do polígono,
 * comprimento da linha). Da camada em edição, a tabela mostra o desenho (state.rascunho); das outras, o que está salvo.
 * Desempenho: páginas de POR_PAGINA linhas; as medidas de cada feição são calculadas uma vez e guardadas (recalcula só a que
 * mudou); a cada mudança, só as linhas da página que mudaram são trocadas, e a página inteira só é refeita quando muda quais
 * feições estão nela (excluir, criar, trocar de página) ou as colunas.
 * Botões (formato da caixa de ferramentas):
 *  - Editar: liga e desliga a edição da camada (a mesma do Editar da caixa). Em edição, nome, observação e colunas criadas
 *    viram campos; o valor entra ao sair da célula (bus 'atributos').
 *  - Salvar: grava as mudanças (bus 'salvar-edicao'). Excluir: as linhas marcadas (ou a escolhida), depois de confirmar.
 *  - Criar linha: toda linha é uma feição com geometria, então liga a ferramenta de desenho do tipo da camada.
 *  - Criar coluna: janela com nome e tipo (texto ou número); entra vazia em todas as feições, na hora (bus 'campos-camada').
 * * Tocar numa linha escolhe a feição (state.feicaoAtual, bus 'feicao-atual'; o mapa a destaca e enquadra, 'mostrar-feicao');
 * escolher no mapa marca a linha e vai à página dela.
 * Recebe: notify(texto, tipo) (tipo 'dica': orientação, que pode estar desligada). Devolve: nada.
 */
export const POR_PAGINA = 100;

/** Valor da célula como texto (número com vírgula decimal) */
const texto = (col, v) => (v === undefined || v === null ? '' : col.tipo === 'numero' && typeof v === 'number' ? String(v).replace('.', ',') : String(v));
/** Atributos da feição, sem as marcas do desenho (para saber se a linha mudou) */
const atributosTexto = (p = {}) => JSON.stringify(Object.entries(p).filter(([k]) => !['mode', 'selected', 'alvo', 'apagada'].includes(k)));

export function iniciarTabela(notify) {
    const bAbrir = byId('tabela-abrir');
    const identificar = iniciarIdentificar(notify);
    let modo = null;               // 'tabela' | 'identificar' | null (os dois desligados)
    const painel = byId('tabela'), titulo = byId('tabela-titulo'), cabecalho = byId('tabela-cabecalho'), corpo = byId('tabela-corpo');
    const bEditar = byId('tabela-editar'), bSalvar = byId('tabela-salvar'), bExcluir = byId('tabela-excluir');
    const bLinha = byId('tabela-criar-linha'), bColuna = byId('tabela-criar-coluna'), bIdentificar = byId('identificar-abrir');
    const dica = byId('tabela-dica');
    const bAnterior = byId('tabela-anterior'), bProxima = byId('tabela-proxima'), textoPagina = byId('tabela-pagina');

    let id = null;                 // camada da tabela (null: tabela fechada)
    let pagina = 0;
    let marcadas = new Set();      // chaves marcadas para excluir
    let vistas = new Map();        // chave → { tr, assinatura }, das linhas da página
    let ordem = [];                // chaves da página, na ordem em que estão montadas
    let assinaturaColunas = '';
    let caixaTodas = null;
    const medidas = new Map();     // chave → { geo (coordenadas em texto), m (medir) }

    const camada = () => (id ? camadaPorId(id) : null);
    const emEdicao = (c) => !!c && state.editando === c.id;
    /** Linhas: { chave, feicao } (chave = id no desenho, na camada em edição, ou a posição na camada) */
    const linhas = (c) => emEdicao(c) ? state.rascunho.map(f => ({ chave: f.id, feicao: f })) : c.feicoes.map((f, i) => ({ chave: i, feicao: f }));
    const atual = (chave) => { const a = state.feicaoAtual; return !!a && a.camada === id && a.chave === chave; };

    /** Medidas da feição, calculadas só quando a geometria muda */
    function medidasDe(chave, f, geo) {
        let x = medidas.get(chave);
        const med = medidor();
        if (!x || x.geo !== geo || x.med !== med) { x = { geo, med, m: medir(f.geometry, med) }; medidas.set(chave, x); }
        return x.m;
    }

    /** Colunas calculadas (só leitura), conforme o tipo da camada */
    function calculadas(c) {
        const pref = state.preferencias, med = medidor(), lista = [];
        const tem = (t) => c.tipo === t || c.tipo === 'misto';
        if (tem('poligono')) {
            lista.push({ rotulo: 'Área', dica: med.descricao.area, valor: (m) => m.tipo === 'poligono' ? textoArea(m.areaM2, pref.area, false) : '' });
            lista.push({ rotulo: 'Perímetro', dica: med.descricao.comprimento, valor: (m) => m.tipo === 'poligono' ? textoDistancia(m.perimetroM, pref.comprimento) : '' });
        }
        if (tem('linha')) lista.push({ rotulo: 'Comprimento', dica: med.descricao.comprimento, valor: (m) => m.tipo === 'linha' ? textoDistancia(m.comprimentoM, pref.comprimento) : '' });
        return lista;
    }

    function th(t, classe, dica) {
        const e = criar('th', classe, t);
        e.scope = 'col';
        if (dica) e.title = dica;
        return e;
    }

    /** Caixa de marcar do GovBR-DS (br-checkbox small, sem texto visível): devolve { bloco, caixa } */
    let nCaixas = 0;
    function caixaMarcar(rotulo, marcada, fn) {
        const bloco = criar('div', 'br-checkbox small tabela-marcar-bloco');
        const caixa = criar('input', 'tabela-marcar');
        caixa.type = 'checkbox';
        caixa.id = 'tabela-marcar-' + (++nCaixas);
        caixa.checked = marcada;
        caixa.setAttribute('aria-label', rotulo);
        const rot = criar('label');
        rot.htmlFor = caixa.id;
        bloco.append(caixa, rot);
        bloco.addEventListener('click', (e) => e.stopPropagation());
        caixa.addEventListener('change', () => fn(caixa.checked));
        return { bloco, caixa };
    }

    /** Célula editável: o valor entra ao sair dela (change); número inválido avisa e volta ao anterior */
    function celulaCampo(chave, col, valor) {
        const td = criar('td', 'col-campo');
        const ent = criar('input', 'tabela-campo');
        ent.type = 'text';
        ent.value = texto(col, valor);
        if (col.tipo === 'numero') ent.inputMode = 'decimal';
        ent.dataset.chave = String(chave);
        ent.dataset.coluna = col.nome;
        ent.setAttribute('aria-label', col.rotulo);
        ent.addEventListener('click', (e) => e.stopPropagation());
        ent.addEventListener('keydown', (e) => { if (e.key === 'Enter') ent.blur(); });
        ent.addEventListener('change', () => {
            try { bus.emit('atributos', chave, { [col.nome]: valorColuna(col.tipo, ent.value) }); }
            catch (err) { notify(err.message, 'erro'); ent.value = texto(col, valor); }
        });
        td.append(ent);
        return td;
    }

    /** Uma linha da tabela (nº = posição na camada) */
    function montarLinha(c, { chave, feicao }, numero, cols, calc, geo) {
        const editando = emEdicao(c);
        const tr = criar('tr', 'tabela-linha' + (atual(chave) ? ' is-atual' : ''));
        tr.dataset.chave = String(chave);
        const tdMarcar = criar('td', 'col-marcar');
        const { bloco, caixa } = caixaMarcar(`Marcar a linha ${numero}`, marcadas.has(chave), (sim) => { if (sim) marcadas.add(chave); else marcadas.delete(chave); botoes(); });
        caixa.disabled = !editando;
        tdMarcar.append(bloco);
        tr.append(tdMarcar, criar('td', 'col-numero', String(numero)));
        const p = feicao.properties || {};
        cols.forEach(col => tr.append(editando ? celulaCampo(chave, col, p[col.nome]) : criar('td', 'col-campo', texto(col, p[col.nome]))));
        if (calc.length) {
            const m = medidasDe(chave, feicao, geo);
            calc.forEach(x => tr.append(criar('td', 'col-calculada', x.valor(m))));
        }
        tr.addEventListener('click', () => escolher(chave, feicao));
        return tr;
    }

    function montarCabecalho(cols, calc) {
        const todas = caixaMarcar('Marcar as linhas da página', false, (sim) => {
            ordem.forEach(k => { if (sim) marcadas.add(k); else marcadas.delete(k); });
            vistas.forEach(({ tr }, k) => { tr.querySelector('.tabela-marcar').checked = marcadas.has(k); });
            botoes();
        });
        const cab = criar('tr');
        const thMarcar = th('', 'col-marcar');
        caixaTodas = todas.caixa;
        thMarcar.append(todas.bloco);
        cab.append(thMarcar, th('Nº', 'col-numero'), ...cols.map(x => th(x.rotulo, 'col-campo', x.tipo === 'numero' ? 'Número' : 'Texto')),
            ...calc.map(x => th(x.rotulo, 'col-calculada', `Calculada, só leitura: ${x.rotulo.toLowerCase()} ${x.dica}`)));
        cabecalho.replaceChildren(cab);
    }

    /** Põe a tabela em dia com a camada, trocando só o que mudou */
    function atualizar() {
        const c = camada();
        if (!c) { fechar(); return; }
        const editando = emEdicao(c), ls = linhas(c), cols = colunasDe(c), calc = calculadas(c);
        const paginas = Math.max(1, Math.ceil(ls.length / POR_PAGINA));
        pagina = Math.min(pagina, paginas - 1);
        titulo.textContent = `Tabela: ${c.nome}`;
        titulo.title = `${c.nome}: ${ROTULO_TIPO[c.tipo]}, ${ls.length} ${ls.length === 1 ? 'feição' : 'feições'}` + (editando ? ', em edição' : '');

        // colunas, unidades ou edição mudaram: cabeçalho e página de novo
        const sigColunas = JSON.stringify([cols, calc.map(x => x.dica), editando, state.preferencias.area, state.preferencias.comprimento]);
        if (sigColunas !== assinaturaColunas) {
            assinaturaColunas = sigColunas;
            montarCabecalho(cols, calc);
            vistas = new Map();
            ordem = [];
        }

        // foco de uma célula em edição: volta ao mesmo lugar se a linha for trocada
        const ativo = document.activeElement;
        const foco = ativo && ativo.classList.contains('tabela-campo') ? { chave: ativo.dataset.chave, coluna: ativo.dataset.coluna } : null;

        const inicio = pagina * POR_PAGINA, fatia = ls.slice(inicio, inicio + POR_PAGINA);
        const mesmas = fatia.length === ordem.length && fatia.every((l, i) => l.chave === ordem[i]);
        const novas = new Map();
        fatia.forEach((l, i) => {
            const geo = JSON.stringify(l.feicao.geometry.coordinates);
            const assinatura = geo + atributosTexto(l.feicao.properties);
            const v = mesmas && vistas.get(l.chave);
            if (v && v.assinatura === assinatura) { novas.set(l.chave, v); return; }
            const tr = montarLinha(c, l, inicio + i + 1, cols, calc, geo);
            if (v) v.tr.replaceWith(tr);
            novas.set(l.chave, { tr, assinatura });
        });
        if (!mesmas) {
            const trs = [...novas.values()].map(v => v.tr);
            if (!trs.length) {
                const tr = criar('tr', 'tabela-vazia');
                const td = criar('td', null, editando ? 'Nenhuma feição. Toque em Criar linha para desenhar uma.' : 'Nenhuma feição.');
                td.colSpan = 2 + cols.length + calc.length;
                tr.append(td);
                trs.push(tr);
            }
            corpo.replaceChildren(...trs);
        }
        vistas = novas;
        ordem = fatia.map(l => l.chave);
        // medidas de feições que saíram da camada não servem mais
        if (medidas.size > ls.length + POR_PAGINA) { const ok = new Set(ls.map(l => l.chave)); [...medidas.keys()].forEach(k => { if (!ok.has(k)) medidas.delete(k); }); }
        if (marcadas.size) { const ok = new Set(ls.map(l => l.chave)); marcadas = new Set([...marcadas].filter(k => ok.has(k))); }

        const num = (n) => n.toLocaleString('pt-BR');
        textoPagina.textContent = ls.length ? `${num(inicio + 1)}–${num(inicio + fatia.length)} de ${num(ls.length)}` : '0 linhas';
        bAnterior.disabled = pagina === 0;
        bProxima.disabled = pagina >= paginas - 1;
        bAnterior.parentElement.hidden = paginas === 1;
        if (foco) {
            const e = corpo.querySelector(`.tabela-campo[data-chave="${CSS.escape(foco.chave)}"][data-coluna="${CSS.escape(foco.coluna)}"]`);
            if (e && e !== document.activeElement) e.focus({ preventScroll: true });
        }
        botoes();
    }

    /** Chave da feição atual, se ela é uma linha da tabela */
    function chaveAtual(c) {
        const a = state.feicaoAtual;
        return a && a.camada === id && linhas(c).some(l => l.chave === a.chave) ? a.chave : null;
    }

    function botoes() {
        const c = camada();
        // botões de alternância: azul cheio = ligado
        const sel = camadaVetorial(state.selecionada), ligada = !!c;
        bAbrir.disabled = !sel;
        bAbrir.classList.toggle('ativa', ligada);
        bAbrir.setAttribute('aria-pressed', String(ligada));
        bAbrir.title = !sel ? (camadaPorId(state.selecionada) ? 'Tabela de atributos: camada de imagem não tem tabela' : 'Tabela de atributos: selecione uma camada na lista')
            : `Tabela de atributos de "${sel.nome}": ${ligada ? 'à mostra (toque para ocultar)' : 'oculta (toque para mostrar)'}`;
        const ident = modo === 'identificar';
        bIdentificar.classList.toggle('ativa', ident);
        bIdentificar.setAttribute('aria-pressed', String(ident));
        bIdentificar.disabled = !sel;
        bIdentificar.title = !sel ? 'Identificar feição: selecione uma camada vetorial na lista'
            : `Identificar feição: ${ident ? 'à mostra (toque para ocultar)' : 'mostra os campos da feição escolhida no mapa'}`;
        dica.hidden = !!sel;
        dica.textContent = state.camadas.length ? 'Selecione uma camada vetorial na lista para abrir a tabela de atributos e identificar feições.'
            : 'Carregue ou crie uma camada para usar a tabela de atributos e identificar feições.';
        if (!c) return;
        const editando = emEdicao(c);
        bEditar.classList.toggle('ativa', editando);
        bEditar.setAttribute('aria-pressed', String(editando));
        bEditar.title = editando ? `Terminar a edição de "${c.nome}"` : `Editar "${c.nome}" (o mesmo botão Editar da caixa de ferramentas)`;
        bSalvar.disabled = !editando || !state.pendente;
        bSalvar.classList.toggle('pendente', !bSalvar.disabled);
        bExcluir.disabled = !editando || !(marcadas.size || chaveAtual(c) !== null);
        bLinha.disabled = bColuna.disabled = !editando;
        if (caixaTodas) {
            caixaTodas.disabled = !editando || !ordem.length;
            caixaTodas.checked = ordem.length > 0 && ordem.every(k => marcadas.has(k));
        }
    }

    /** Abre a tabela da camada (vetorial) dada */
    function abrir(sel) {
        fechar();
        id = sel.id;
        painel.hidden = false;
        // a feição já escolhida no mapa: abre na página dela
        const a = state.feicaoAtual;
        if (a && a.camada === id) { const i = linhas(sel).findIndex(l => l.chave === a.chave); if (i >= 0) pagina = Math.floor(i / POR_PAGINA); }
        atualizar();
        const tr = corpo.querySelector('.tabela-linha.is-atual');
        if (tr) tr.scrollIntoView({ block: 'nearest' });
    }

    function fechar() {
        id = null;
        pagina = 0;
        marcadas = new Set();
        vistas = new Map();
        ordem = [];
        assinaturaColunas = '';
        caixaTodas = null;
        medidas.clear();
        cabecalho.replaceChildren();
        corpo.replaceChildren();
        painel.hidden = true;
        botoes();
    }

    function escolher(chave, feicao) {
        state.feicaoAtual = { camada: id, chave };
        bus.emit('feicao-atual', state.feicaoAtual);
        bus.emit('mostrar-feicao', feicao);
    }

    /** Feição escolhida (no mapa ou na tabela): vai à página dela, se preciso, e marca a linha */
    function marcarAtual() {
        const c = camada();
        if (!c) return;
        const a = state.feicaoAtual;
        if (a && a.camada === id) {
            const i = linhas(c).findIndex(l => l.chave === a.chave);
            if (i >= 0 && Math.floor(i / POR_PAGINA) !== pagina) { pagina = Math.floor(i / POR_PAGINA); atualizar(); }
        }
        vistas.forEach(({ tr }, k) => {
            const sim = atual(k);
            tr.classList.toggle('is-atual', sim);
            if (sim) tr.scrollIntoView({ block: 'nearest' });
        });
        botoes();
    }

    /** Põe a tela de acordo com o modo e a camada selecionada: a tabela segue a seleção; sem camada vetorial, some */
    function sincronizar() {
        if (modo === 'identificar' && !camadaVetorial(state.selecionada)) modo = null;
        const sel = modo === 'tabela' ? camadaVetorial(state.selecionada) : null;
        if (sel && sel.id !== id) abrir(sel);
        else if (!sel && id) fechar();
        identificar.mostrar(modo === 'identificar');
        botoes();
    }
    const alternarModo = (m) => { modo = modo === m ? null : m; sincronizar(); };
    bAbrir.addEventListener('click', () => alternarModo('tabela'));
    bIdentificar.addEventListener('click', () => alternarModo('identificar'));
    bAnterior.addEventListener('click', () => { if (pagina > 0) { pagina--; atualizar(); } });
    bProxima.addEventListener('click', () => { pagina++; atualizar(); });
    bEditar.addEventListener('click', () => { if (camada()) bus.emit('pedir-edicao', id); });
    bSalvar.addEventListener('click', () => bus.emit('salvar-edicao'));
    bExcluir.addEventListener('click', async () => {
        const c = camada();
        if (!emEdicao(c)) return;
        const chaves = marcadas.size ? [...marcadas] : chaveAtual(c) !== null ? [chaveAtual(c)] : [];
        if (!chaves.length) return;
        const n = chaves.length;
        const r = await perguntar({
            titulo: 'Excluir feições', texto: `Excluir ${n === 1 ? 'a feição escolhida' : `as ${n} feições marcadas`} da camada "${c.nome}"? Dá para desfazer até salvar.`,
            botoes: [{ valor: 'nao', rotulo: 'Cancelar' }, { valor: 'sim', rotulo: 'Excluir', primario: true }],
        });
        if (r !== 'sim' || !emEdicao(c)) return;
        marcadas = new Set();
        chaves.forEach(k => bus.emit('excluir-feicao', k));
        notify(`${n === 1 ? 'Feição excluída' : `${n} feições excluídas`} (falta Salvar).`, 'sucesso');
    });
    bLinha.addEventListener('click', () => {
        const c = camada();
        if (!emEdicao(c)) return;
        if (!TIPOS[c.tipo]) { notify('Camada mista: escolha Polígono, Linha ou Ponto na caixa de ferramentas e desenhe a feição no mapa.', 'aviso'); return; }
        definirFerramenta(c.tipo);
        notify(`Desenhe ${{ poligono: 'o polígono', linha: 'a linha', ponto: 'o ponto' }[c.tipo]} no mapa.`, 'dica');
    });

    // --- janela Criar coluna
    const dlg = byId('coluna-dialog'), nome = byId('coluna-nome'), tipo = byId('coluna-tipo'), erro = byId('coluna-erro');
    dlg.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => dlg.close()));
    fecharPeloFundo(dlg);
    bColuna.addEventListener('click', () => {
        nome.value = '';
        erro.hidden = true;
        dlg.showModal();
        nome.focus();
    });
    byId('coluna-ok').addEventListener('click', () => {
        const c = camada();
        if (!c) { dlg.close(); return; }
        try {
            const n = nomeColuna(nome.value, c);
            dlg.close();
            bus.emit('campos-camada', c.id, [...(c.campos || []), { nome: n, tipo: tipo.value }]);
            notify(`Coluna "${n}" criada na camada "${c.nome}".`, 'sucesso');
        } catch (e) { definirFeedback(erro, e.message); }
    });
    nome.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); byId('coluna-ok').click(); } });

    // com a tabela fechada, nada disto monta ou calcula
    const seAberta = () => { if (id) atualizar(); else botoes(); };
    ['camadas', 'rascunho', 'preferencias'].forEach(ev => bus.on(ev, seAberta));
    bus.on('edicao', () => { if (id) { medidas.clear(); marcadas = new Set(); atualizar(); } else botoes(); });
    bus.on('selecionada', sincronizar);
    bus.on('pendente', () => { if (id) botoes(); });
    bus.on('feicao-atual', marcarAtual);
    fechar();
}

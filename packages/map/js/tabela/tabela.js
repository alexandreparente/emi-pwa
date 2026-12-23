import { ROTULO_TIPO, colunasDe, nomeColuna, valorColuna } from '../nucleo/camadas-regras.js';
import { medir } from '../nucleo/geo/feicoes.js';
import { textoArea, textoDistancia } from '../nucleo/geo/textos.js';
import { byId, criar, fecharPeloFundo } from '#interface/componentes/dom.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { bus, camadaPorId, camadaVetorial, medidor, state } from '../nucleo/aplicativo-estado.js';
import { iniciarIdentificar } from './identificar.js';
import { criarDialogoFiltro } from './filtro-dialogo.js';
import { criterioDe, filtroAtivo } from '../nucleo/filtro-regras.js';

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
 *  - Salvar: grava as mudanças (bus 'salvar-edicao'). Excluir feição fica na caixa de ferramentas.
 *  - Enquadrar feição: enquadra no mapa a feição escolhida (bus 'enquadrar-feicao'); inativo sem feição escolhida.
 *  - Criar coluna: janela com nome e tipo (texto ou número); entra vazia em todas as feições, na hora (bus 'campos-camada').
 *  - Filtro: janela com as regras (./filtro-dialogo.js); com o filtro ligado, a tabela só tem as feições que passam (na camada
 *    em edição, as do desenho, que já são só as que passam e as novas) e o rodapé diz "N de M feições"; o botão fica azul
 *    cheio, com a dica "Filtro ligado: N regras". Inativo com a camada em edição (o filtro continua valendo).
 * * Tocar numa linha escolhe a feição (state.feicaoAtual, bus 'feicao-atual'; o mapa a destaca, sem mover);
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
    const bEditar = byId('tabela-editar'), bSalvar = byId('tabela-salvar');
    const bEnquadrar = byId('tabela-enquadrar'), bColuna = byId('tabela-criar-coluna'), bIdentificar = byId('identificar-abrir');
    const dica = byId('tabela-dica'), bFiltro = byId('tabela-filtro');
    const dialogoFiltro = criarDialogoFiltro();
    const bAnterior = byId('tabela-anterior'), bProxima = byId('tabela-proxima'), textoPagina = byId('tabela-pagina');

    let id = null;                 // camada da tabela (null: tabela fechada)
    let pagina = 0;
    let vistas = new Map();        // chave → { tr, assinatura }, das linhas da página
    let ordem = [];                // chaves da página, na ordem em que estão montadas
    let assinaturaColunas = '';
    const medidas = new Map();     // chave → { geo (coordenadas em texto), m (medir) }

    const camada = () => (id ? camadaPorId(id) : null);
    const emEdicao = (c) => !!c && state.editando === c.id;
    /** Linhas: { chave, feicao } (chave = id no desenho, na camada em edição, ou a posição na camada) */
    const linhas = (c) => {
        if (emEdicao(c)) return state.rascunho.map(f => ({ chave: f.id, feicao: f }));
        const passa = criterioDe(c), ls = [];
        c.feicoes.forEach((f, i) => { if (passa(f)) ls.push({ chave: i, feicao: f }); });
        return ls;
    };
    /** Total de feições da camada, com as que o filtro tira (na edição, as do desenho e as ocultas) */
    const totalDe = (c) => (emEdicao(c) ? state.rascunho.length + state.ocultasEdicao : c.feicoes.length);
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
            lista.push({ rotulo: 'Área', dica: med.descricao.area, valor: (m) => m.tipo === 'poligono' ? textoArea(m.areaM2, pref.area, false, pref.casas.area) : '' });
            lista.push({ rotulo: 'Perímetro', dica: med.descricao.comprimento, valor: (m) => m.tipo === 'poligono' ? textoDistancia(m.perimetroM, pref.comprimento, pref.casas.comprimento) : '' });
        }
        if (tem('linha')) lista.push({ rotulo: 'Comprimento', dica: med.descricao.comprimento, valor: (m) => m.tipo === 'linha' ? textoDistancia(m.comprimentoM, pref.comprimento, pref.casas.comprimento) : '' });
        return lista;
    }

    function th(t, classe, dica) {
        const e = criar('th', classe, t);
        e.scope = 'col';
        if (dica) e.title = dica;
        return e;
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
        tr.append(criar('td', 'col-numero', String(numero)));
        const p = feicao.properties || {};
        cols.forEach(col => tr.append(editando ? celulaCampo(chave, col, p[col.nome]) : criar('td', 'col-campo', texto(col, p[col.nome]))));
        if (calc.length) {
            const m = medidasDe(chave, feicao, geo);
            calc.forEach(x => tr.append(criar('td', 'col-calculada', x.valor(m))));
        }
        tr.addEventListener('click', () => escolher(chave));
        return tr;
    }

    function montarCabecalho(cols, calc) {
        const cab = criar('tr');
        cab.append(th('Nº', 'col-numero'), ...cols.map(x => th(x.rotulo, 'col-campo', x.tipo === 'numero' ? 'Número' : 'Texto')),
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
        const sigColunas = JSON.stringify([cols, calc.map(x => x.dica), editando, state.preferencias.area, state.preferencias.comprimento, state.preferencias.casas]);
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
                const td = criar('td', null, editando ? 'Nenhuma feição. Desenhe uma no mapa com a caixa de ferramentas.' : 'Nenhuma feição.');
                td.colSpan = 1 + cols.length + calc.length;
                tr.append(td);
                trs.push(tr);
            }
            corpo.replaceChildren(...trs);
        }
        vistas = novas;
        ordem = fatia.map(l => l.chave);
        // medidas de feições que saíram da camada não servem mais
        if (medidas.size > ls.length + POR_PAGINA) { const ok = new Set(ls.map(l => l.chave)); [...medidas.keys()].forEach(k => { if (!ok.has(k)) medidas.delete(k); }); }

        const num = (n) => n.toLocaleString('pt-BR');
        const filtrando = filtroAtivo(c), total = totalDe(c);
        const faixa = paginas > 1 ? `${num(inicio + 1)}–${num(inicio + fatia.length)} de ${num(ls.length)}` : '';
        const resumo = filtrando ? `${num(ls.length)} de ${num(total)} ${total === 1 ? 'feição' : 'feições'}` : '';
        textoPagina.textContent = [faixa, resumo].filter(Boolean).join(' · ') || (ls.length ? '' : '0 linhas');
        bAnterior.disabled = pagina === 0;
        bProxima.disabled = pagina >= paginas - 1;
        bAnterior.hidden = bProxima.hidden = paginas === 1;
        bAnterior.parentElement.hidden = paginas === 1 && !filtrando;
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
        bAbrir.title = 'Tabela de atributos';
        const ident = modo === 'identificar';
        bIdentificar.classList.toggle('ativa', ident);
        bIdentificar.setAttribute('aria-pressed', String(ident));
        bIdentificar.disabled = !sel;
        bIdentificar.title = 'Identificar feição';
        dica.hidden = !!sel;
        dica.textContent = state.camadas.length ? 'Selecione uma camada vetorial na lista para abrir a tabela de atributos e identificar feições.'
            : 'Carregue ou crie uma camada para usar a tabela de atributos e identificar feições.';
        if (!c) return;
        const editando = emEdicao(c);
        bEditar.classList.toggle('ativa', editando);
        bEditar.setAttribute('aria-pressed', String(editando));
        const consulta = !!c.consulta;   // camada de consulta: apenas consulta
        bEditar.disabled = consulta;
        bEditar.title = consulta ? 'Apenas consulta' : 'Editar camada';
        bEditar.toggleAttribute('data-dica-sempre', consulta);
        bSalvar.disabled = !editando || !state.pendente;
        bSalvar.classList.toggle('pendente', !bSalvar.disabled);
        bColuna.disabled = !editando;
        bEnquadrar.disabled = chaveAtual(c) === null;
        const n = c.filtro ? c.filtro.regras.length : 0, ligadoF = filtroAtivo(c);
        bFiltro.disabled = editando;
        bFiltro.classList.toggle('ativa', ligadoF);
        bFiltro.setAttribute('aria-pressed', String(ligadoF));
        bFiltro.title = editando ? 'Termine a edição para mudar o filtro' : ligadoF ? `Filtro ligado: ${n} ${n === 1 ? 'regra' : 'regras'}` : n ? 'Filtro desligado' : 'Filtro';
        bFiltro.toggleAttribute('data-dica-sempre', editando || n > 0);   // informação que só está na dica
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
        vistas = new Map();
        ordem = [];
        assinaturaColunas = '';
        medidas.clear();
        cabecalho.replaceChildren();
        corpo.replaceChildren();
        painel.hidden = true;
        botoes();
    }

    function escolher(chave) {
        state.feicaoAtual = { camada: id, chave };
        bus.emit('feicao-atual', state.feicaoAtual);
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
    bEnquadrar.addEventListener('click', () => {
        const c = camada(), k = c ? chaveAtual(c) : null;
        const l = k === null ? null : linhas(c).find(x => x.chave === k);
        if (l) bus.emit('enquadrar-feicao', l.feicao);
    });

    bFiltro.addEventListener('click', () => { const c = camada(); if (c && !emEdicao(c)) dialogoFiltro.abrir(c); });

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
    bus.on('edicao', () => { if (id) { medidas.clear(); atualizar(); } else botoes(); });
    bus.on('selecionada', sincronizar);
    bus.on('pendente', () => { if (id) botoes(); });
    bus.on('feicao-atual', marcarAtual);
    fechar();
}

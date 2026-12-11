import { mensagem, umaLinha } from './apoio.js';

/**
 * Estado de edição da janela de Configurações: qual item de cada lista está aberto no formulário.
 *  - Clique no item (visualizar): os dados dele vão para o formulário, inativo (campos desabilitados e em cinza, classe
 *    `is-visualizando` no painel); o lápis libera a edição. Clicar de novo no mesmo item, ou em Cancelar, fecha.
 *  - Lápis (selecionar): abre direto para editar (o botão vira "Atualizar" e aparece "Cancelar").
 *  - Item do aplicativo que não se edita (logotipo, seta de norte, fonte): `visualizarFixo` só o mostra.
 *
 * Item do aplicativo (edição não destrutiva, nucleo/util/substituicoes.js): `selecionarOficial` abre os dados dele; ao
 * gravar, `persistir` cria a cópia do usuário com `substitui` e `base`. Na cópia aberta aparece "Restaurar padrão do
 * aplicativo" (botão `restaurar` do formulário, por padrão o id do Cancelar com "-restaurar").
 *
 *   const edicao = criarEdicao({
 *     formularios: FORMS,                  // registro { tipo: { label, msg, button, cancel, fill(item), clear(), nomeFixo? } } (pode ser preenchido depois)
 *                                          // nomeFixo: id do campo de nome, só leitura na edição de um item do aplicativo (o nome o identifica)
 *     listar: (tipo) => itensDoUsuario,    // itens guardados do tipo
 *     redesenhar: () => renderAll(),
 *     gravar: { addItem, updateItem },
 *     ehFixo: (tipo, id) => false,         // o id é de um item que já vem com o aplicativo (pode estar selecionado sem ser do usuário)
 *     especiais: { tipo: { mensagem(item), abrir(item) } },   // tipos cujo clique abre um editor próprio, em vez do formulário
 *   })
 */
export function criarEdicao({ formularios, listar, redesenhar, gravar, ehFixo = () => false, especiais = {} }) {
    const id = {};
    /** Item do aplicativo aberto no formulário, por tipo: { id, base } (sem cópia do usuário ainda) */
    const oficial = {};
    /** Tipos com o item aberto só para ver (formulário inativo) e, entre eles, os itens do aplicativo que não se editam */
    const vendo = {}, fixo = {};
    const tipos = () => Object.keys(formularios);
    const botaoRestaurar = (f) => document.getElementById(f.restaurar || String(f.cancel).replace(/-cancel$/, '-restaurar'));

    /** O item do usuário aberto no formulário, ou null */
    const item = (tipo) => id[tipo] ? listar(tipo).find(i => i.id === id[tipo]) || null : null;

    /** Painel (aba) do formulário do tipo */
    const painel = (tipo) => document.getElementById(formularios[tipo].button)?.closest('.settings-panel') || null;
    /** Campos e botões do formulário (fora da lista; Cancelar e Restaurar continuam ativos) */
    const controles = (tipo) => {
        const p = painel(tipo), f = formularios[tipo];
        if (!p) return [];
        const livres = [f.cancel, botaoRestaurar(f)?.id];
        return [...p.querySelectorAll('input, select, textarea, button')].filter(c => !c.closest('.queue-container') && !livres.includes(c.id));
    };
    /** Formulário inativo (só ver): desabilita os campos ativos e marca quais foram, para devolvê-los depois */
    function travar(tipo) {
        painel(tipo)?.classList.add('is-visualizando');
        controles(tipo).forEach(c => { if (!c.disabled) { c.disabled = true; c.dataset.vendo = '1'; } });
    }
    /** Devolve o formulário à edição (antes de preencher ou limpar, que acertam o estado dos botões) */
    function liberar(tipo) {
        const p = painel(tipo);
        if (!p) return;
        p.classList.remove('is-visualizando');
        p.querySelectorAll('[data-vendo]').forEach(c => { c.disabled = false; delete c.dataset.vendo; });
    }
    const sair = (tipo) => { delete id[tipo]; delete oficial[tipo]; delete vendo[tipo]; delete fixo[tipo]; liberar(tipo); };

    /** Abre um item no formulário, só para ver; `marcar` grava o que mais o identifica (oficial, fixo) antes de redesenhar */
    function ver(tipo, chave, item, texto, marcar = () => {}) {
        sair(tipo);
        id[tipo] = chave;
        vendo[tipo] = true;
        marcar();
        formularios[tipo].fill(item);
        mensagem(formularios[tipo].msg, texto, 'info');
        redesenhar();
    }
    const vendoMesmo = (tipo, chave) => id[tipo] === chave && vendo[tipo];
    /** Do item aberto para ver à edição, sem preencher de novo */
    function editarAberto(tipo, texto) {
        delete vendo[tipo];
        liberar(tipo);
        mensagem(formularios[tipo].msg, texto, 'info');
        redesenhar();
    }

    /** Sai da edição: limpa o formulário e a mensagem e tira o destaque do item */
    function parar(tipo) {
        sair(tipo);
        formularios[tipo].clear();
        mensagem(formularios[tipo].msg, '');
        redesenhar();
    }

    const textoEdicao = (form, it) => 'Editando ' + (it.substitui ? 'a sua versão de ' : '') + form.label + ' "' + umaLinha(it.name) + '". Altere os dados e clique em Atualizar, ou em Cancelar para desistir.'
        + (it.substitui ? ' Restaurar padrão apaga a sua versão.' : '');
    const textoEdicaoOficial = (form, item) => 'Editando ' + form.label + ' "' + umaLinha(item.name) + '", que vem com o aplicativo. Ao clicar em Atualizar, a sua versão passa a valer no lugar do original, que fica guardado e pode ser restaurado.';
    const textoVer = (form, nome, extra) => 'Visualizando ' + form.label + ' "' + umaLinha(nome) + '"' + extra;

    return {
        id, item, parar,

        /** O item aberto do tipo está só para ver */
        visualizando: (tipo) => !!vendo[tipo],

        /** Clique em um item do usuário: mostra os dados no formulário, inativo; clicar de novo fecha */
        visualizar(tipo, itemId) {
            const it = listar(tipo).find(i => i.id === itemId);
            if (!it) return;
            if (vendoMesmo(tipo, itemId)) { parar(tipo); return; }
            ver(tipo, itemId, it, textoVer(formularios[tipo], it.name, '. Clique no lápis para editar.'));
        },

        /** Clique em um item do aplicativo que se edita: mostra os dados, inativo; o lápis abre a edição */
        visualizarOficial(tipo, idOficial, item, base) {
            if (vendoMesmo(tipo, idOficial)) { parar(tipo); return; }
            ver(tipo, idOficial, item, textoVer(formularios[tipo], item.name, ', que vem com o aplicativo. Clique no lápis para editar.'), () => { oficial[tipo] = { id: idOficial, base }; });
        },

        /** Clique em um item do aplicativo que não se edita (logotipo, seta, fonte): só mostra */
        visualizarFixo(tipo, chave, item) {
            if (vendoMesmo(tipo, chave)) { parar(tipo); return; }
            ver(tipo, chave, item, textoVer(formularios[tipo], item.name, '. Itens que vêm com o aplicativo não podem ser editados.'), () => { fixo[tipo] = chave; });
        },

        /** Clique em um item da lista: abre os dados dele no formulário (ou no editor próprio do tipo) */
        selecionar(tipo, itemId) {
            const it = listar(tipo).find(i => i.id === itemId);
            if (!it) return;
            const especial = especiais[tipo], form = formularios[tipo];
            if (!especial && vendoMesmo(tipo, itemId)) { editarAberto(tipo, textoEdicao(form, it)); return; }
            if (!especial && id[tipo] === itemId) { parar(tipo); return; }
            sair(tipo);
            id[tipo] = itemId;
            form.fill(it);
            mensagem(form.msg, especial ? especial.mensagem(it) : textoEdicao(form, it), 'info');
            redesenhar();
            if (especial) especial.abrir(it);
        },

        /**
         * Abre no formulário um item do aplicativo (`item` no formato do formulário, `base` a impressão do original).
         * Clicar de novo no mesmo item fecha a edição.
         */
        selecionarOficial(tipo, idOficial, item, base) {
            const form = formularios[tipo];
            if (vendoMesmo(tipo, idOficial) && oficial[tipo]) { editarAberto(tipo, textoEdicaoOficial(form, item)); return; }
            if (id[tipo] === idOficial) { parar(tipo); return; }
            sair(tipo);
            id[tipo] = idOficial;
            oficial[tipo] = { id: idOficial, base };
            form.fill(item);
            mensagem(form.msg, textoEdicaoOficial(form, item), 'info');
            redesenhar();
        },

        /** Item do aplicativo aberto no formulário ({ id, base }) ou null */
        oficialAberto: (tipo) => (oficial[tipo] && id[tipo] === oficial[tipo].id) ? oficial[tipo] : null,

        /** Guarda os dados: atualiza o item em edição (`atual`), cria a cópia do item do aplicativo aberto ou acrescenta um novo */
        persistir(tipo, atual, raw) {
            if (atual) return gravar.updateItem(tipo, atual.id, raw);
            const of = oficial[tipo] && id[tipo] === oficial[tipo].id ? oficial[tipo] : null;
            return gravar.addItem(tipo, of ? { ...raw, substitui: of.id, base: of.base } : raw);
        },

        /** Termina um Adicionar bem-sucedido: em edição (item do usuário ou do aplicativo), o formulário volta ao estado de item novo */
        concluir(tipo, atual) {
            if (!atual && !oficial[tipo]) return;
            sair(tipo);
            formularios[tipo].clear();
            redesenhar();
        },

        /** Cancela as edições abertas (fechar a janela ou abri-la de novo começa sempre com os formulários de item novo) */
        cancelarTodas() { tipos().forEach(t => { if (id[t]) parar(t); }); },

        /** Antes de redesenhar: um item removido enquanto estava aberto sai da edição */
        limparRemovidos() {
            tipos().forEach(t => {
                if (id[t] && fixo[t] !== id[t] && !listar(t).some(i => i.id === id[t]) && !ehFixo(t, id[t])) { sair(t); formularios[t].clear(); }
            });
        },

        /**
         * Botão do formulário: "Adicionar" (item novo) ou "Atualizar" (item aberto), e "Cancelar" só durante a edição.
         * `semTexto`: tipos cujo botão não muda de texto; `semCancelar`: tipos sem o botão Cancelar.
         */
        sincronizarBotoes({ semTexto = [], semCancelar = [] } = {}) {
            tipos().forEach(t => {
                const editando = !!id[t], f = formularios[t];
                if (vendo[t]) travar(t);
                if (!semTexto.includes(t)) document.getElementById(f.button).textContent = editando ? 'Atualizar' : 'Adicionar';
                if (!semCancelar.includes(t)) document.getElementById(f.cancel).hidden = !editando;
                const r = botaoRestaurar(f), aberto = item(t), doAplicativo = !!(oficial[t] && id[t] === oficial[t].id) || !!(aberto && aberto.substitui);
                if (r) r.hidden = !(aberto && aberto.substitui);
                const nome = f.nomeFixo && document.getElementById(f.nomeFixo);
                if (nome) { nome.readOnly = doAplicativo; nome.title = doAplicativo ? 'O nome identifica o item do aplicativo e não muda; para outro nome, crie um item novo.' : ''; }
            });
        },
    };
}

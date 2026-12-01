import { mensagem, umaLinha } from './apoio.js';

/**
 * Estado de edição da janela de Configurações: qual item de cada lista está aberto no formulário. Ao clicar em um
 * item do usuário, os dados dele vão para o formulário (o botão vira "Atualizar" e aparece "Cancelar"); clicar de novo
 * no mesmo item, ou em Cancelar, volta ao formulário de item novo.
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
    const tipos = () => Object.keys(formularios);
    const botaoRestaurar = (f) => document.getElementById(f.restaurar || String(f.cancel).replace(/-cancel$/, '-restaurar'));

    /** O item do usuário aberto no formulário, ou null */
    const item = (tipo) => id[tipo] ? listar(tipo).find(i => i.id === id[tipo]) || null : null;

    /** Sai da edição: limpa o formulário e a mensagem e tira o destaque do item */
    function parar(tipo) {
        delete id[tipo];
        delete oficial[tipo];
        formularios[tipo].clear();
        mensagem(formularios[tipo].msg, '');
        redesenhar();
    }

    return {
        id, item, parar,

        /** Clique em um item da lista: abre os dados dele no formulário (ou no editor próprio do tipo) */
        selecionar(tipo, itemId) {
            const it = listar(tipo).find(i => i.id === itemId);
            if (!it) return;
            const especial = especiais[tipo];
            if (!especial && id[tipo] === itemId) { parar(tipo); return; }
            id[tipo] = itemId;
            delete oficial[tipo];
            const form = formularios[tipo];
            form.fill(it);
            mensagem(form.msg, especial ? especial.mensagem(it)
                : 'Editando ' + (it.substitui ? 'a sua versão de ' : '') + form.label + ' "' + umaLinha(it.name) + '". Altere os dados e clique em Atualizar, ou em Cancelar para desistir.'
                    + (it.substitui ? ' Restaurar padrão do aplicativo apaga a sua versão.' : ''));
            redesenhar();
            if (especial) especial.abrir(it);
        },

        /**
         * Abre no formulário um item do aplicativo (`item` no formato do formulário, `base` a impressão do original).
         * Clicar de novo no mesmo item fecha a edição.
         */
        selecionarOficial(tipo, idOficial, item, base) {
            if (id[tipo] === idOficial) { parar(tipo); return; }
            id[tipo] = idOficial;
            oficial[tipo] = { id: idOficial, base };
            const form = formularios[tipo];
            form.fill(item);
            mensagem(form.msg, 'Editando ' + form.label + ' "' + umaLinha(item.name) + '", que vem com o aplicativo. Ao clicar em Atualizar, a sua versão passa a valer no lugar do original, que fica guardado e pode ser restaurado.');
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
            delete id[tipo];
            delete oficial[tipo];
            formularios[tipo].clear();
            redesenhar();
        },

        /** Cancela as edições abertas (fechar a janela ou abri-la de novo começa sempre com os formulários de item novo) */
        cancelarTodas() { tipos().forEach(t => { if (id[t]) parar(t); }); },

        /** Antes de redesenhar: um item removido enquanto estava aberto sai da edição */
        limparRemovidos() {
            tipos().forEach(t => {
                if (id[t] && !listar(t).some(i => i.id === id[t]) && !ehFixo(t, id[t])) { delete id[t]; delete oficial[t]; formularios[t].clear(); }
            });
        },

        /**
         * Botão do formulário: "Adicionar" (item novo) ou "Atualizar" (item aberto), e "Cancelar" só durante a edição.
         * `semTexto`: tipos cujo botão não muda de texto; `semCancelar`: tipos sem o botão Cancelar.
         */
        sincronizarBotoes({ semTexto = [], semCancelar = [] } = {}) {
            tipos().forEach(t => {
                const editando = !!id[t], f = formularios[t];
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

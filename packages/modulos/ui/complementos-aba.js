import { lerComplementos } from '#nucleo/util/complementos-pacote.js';
import { instalarComplementos, listarComplementos, removerComplemento } from '#plataforma/persistencia/complementos-instalados.js';
import { itemLista } from '../editores/configuracoes/item-lista.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { perguntar } from '#interface/componentes/govbr-ds-mod/pergunta/pergunta.js';

/**
 * Configurações > Geral > Complementos, comum aos dois aplicativos: instala um pacote .zip com itens_addons/<nome>/ (lido por
 * nucleo/util/complementos-pacote.js, gravado por persistencia/complementos-instalados.js) e lista os instalados, um por pasta, cada um com a
 * lixeira (apaga a pasta). Os catálogos são lidos ao abrir o aplicativo: depois de instalar ou remover, uma pergunta oferece
 * atualizar agora (recarrega a página) ou depois (a janela de Configurações continua aberta).
 * Ids (descrição das abas, configuracoes-abas.js): pref-complementos (arquivo), pref-complementos-msg, pref-complementos-count, pref-complementos-list.
 * Recebe: nada. Devolve: nada.
 */
function mensagem(texto, erro) {
    definirFeedback($('pref-complementos-msg'), texto, erro === true ? 'erro' : erro || 'sucesso');
}

const contagem = (n) => n + (n === 1 ? ' arquivo' : ' arquivos');

/** Pergunta se atualiza o aplicativo agora; "Depois" deixa o aviso de que os itens mudam na próxima abertura */
async function atualizar(titulo, feito) {
    await mostrarInstalados();
    mensagem(feito);
    const r = await perguntar({
        titulo, texto: feito + ' Os catálogos mudam quando o aplicativo é atualizado. Atualizar agora?',
        botoes: [{ valor: 'depois', rotulo: 'Depois' }, { valor: 'agora', rotulo: 'Atualizar agora', primario: true }],
    });
    if (r === 'agora') location.reload();
    else mensagem(feito + ' Os catálogos mudam na próxima vez que o aplicativo for aberto ou atualizado.');
}

async function remover(nome) {
    const r = await perguntar({
        titulo: 'Remover complemento', texto: 'Remover o complemento "' + nome + '"? Os itens dele saem dos catálogos.',
        botoes: [{ valor: 'nao', rotulo: 'Cancelar' }, { valor: 'sim', rotulo: 'Remover', primario: true }],
    });
    if (r !== 'sim') return;
    try {
        await removerComplemento(nome);
        await atualizar('Complemento removido', 'Complemento "' + nome + '" removido.');
    } catch (err) { mensagem('Não foi possível remover: ' + err.message + '.', true); }
}

async function mostrarInstalados() {
    const lista = await listarComplementos();
    $('pref-complementos-count').textContent = 'Complementos instalados (' + lista.length + ')';
    const vazio = document.createElement('p');
    vazio.className = 'report-info';
    vazio.textContent = 'Nenhum complemento instalado.';
    $('pref-complementos-list').replaceChildren(...(lista.length ? lista.map(c => itemLista({
        texto: c.nome + ' — ' + c.pastas.join(', '), dica: 'itens_addons/' + c.nome + ': ' + contagem(c.arquivos),
        tituloRemover: 'Remover ' + c.nome, aoRemover: () => remover(c.nome),
    })) : [vazio]));
}

async function instalar(input) {
    const arquivo = input.files[0];
    input.value = '';
    if (!arquivo) return;
    mensagem('Lendo ' + arquivo.name + '…', 'info');
    try {
        const { complementos, ignorados } = await lerComplementos(await arquivo.arrayBuffer());
        await instalarComplementos(complementos);
        await atualizar(complementos.length === 1 ? 'Complemento instalado' : 'Complementos instalados',
            'Instalado: ' + complementos.map(c => c.nome + ' (' + contagem(c.arquivos.length) + ')').join(', ') + (ignorados.length ? '. Ignorados: ' + ignorados.join(', ') : '') + '.');
    } catch (err) { mensagem('Não foi possível instalar: ' + err.message + '.', true); }
}

export function initComplementos() {
    $('pref-complementos').addEventListener('change', (e) => instalar(e.target));
    mostrarInstalados().catch(err => mensagem('Não foi possível ler os complementos: ' + err.message + '.', true));
}

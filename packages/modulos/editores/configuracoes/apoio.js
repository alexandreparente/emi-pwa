import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';

/** Funções pequenas da janela de Configurações: sem estado e sem dependência dos outros módulos dela. */

/** Mostra uma mensagem de resultado abaixo de um formulário, no feedback do GovBR-DS (texto vazio esconde). O terceiro
 *  parâmetro é true para erro, nada para sucesso, ou o tipo ('info', 'sucesso', 'aviso' ou 'erro') */
export function mensagem(id, texto, erro) {
    definirFeedback(document.getElementById(id), texto, erro === true ? 'erro' : erro || 'sucesso');
}

/** Lê o arquivo de texto escolhido em um <input type=file>; devolve null se nenhum foi escolhido */
export async function lerEscolhido(input) {
    const arquivo = input.files[0];
    if (!arquivo) return null;
    const text = await arquivo.text();
    input.value = '';
    return { name: arquivo.name, text };
}

/** Nome do item em uma linha só (cargos e timbres podem ter mais de uma) */
export const umaLinha = (texto) => String(texto).replace(/\n/g, ' / ');

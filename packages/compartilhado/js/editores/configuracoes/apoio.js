/** Funções pequenas da janela de Configurações: sem estado e sem dependência dos outros módulos dela. */

/** Mostra uma mensagem de resultado (ou de erro) abaixo de um formulário */
export function mensagem(id, texto, erro) {
    const p = document.getElementById(id);
    p.textContent = texto;
    p.classList.toggle('is-error', !!erro);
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

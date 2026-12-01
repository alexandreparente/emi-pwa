/** Limpeza de texto digitado e identificadores dos itens do usuário (comuns aos dois aplicativos). */

/** Uma linha só: quebras e espaços repetidos viram um espaço; sem espaços nas pontas */
export const limpar = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();

/** Texto em várias linhas: espaços repetidos juntados, linhas vazias descartadas, no máximo `maxLinhas` linhas e `maxCaracteres` caracteres */
export function limparLinhas(v, maxLinhas, maxCaracteres) {
    const linhas = String(v == null ? '' : v).replace(/\r\n?/g, '\n').split('\n')
        .map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, maxLinhas);
    return linhas.join('\n').slice(0, maxCaracteres).trim();
}

/** Identificador de item do usuário: "u-" e de 3 a 40 letras, números, "_" ou "-" */
export const idUsuarioValido = (v) => typeof v === 'string' && /^u-[\w-]{3,40}$/.test(v);

/** Identificador novo de um item do usuário */
export const novoIdUsuario = () => 'u-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

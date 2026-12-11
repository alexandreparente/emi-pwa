/** Arquivo de definições (.json) do layout: validação do conteúdo lido (a gravação está em ui/settings-file.js). */

/** Valida e devolve o objeto; lança erro com mensagem para o usuário */
export function validar(txt) {
    let j;
    try { j = JSON.parse(txt); } catch { throw new Error('Arquivo de definições inválido (JSON).'); }
    if (!j || j.app !== 'emilayout') throw new Error('Este arquivo não é uma definição do EMILayout.');
    return j;
}

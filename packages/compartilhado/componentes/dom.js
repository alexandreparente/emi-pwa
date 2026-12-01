/** Utilitários de DOM e de arquivos, comuns aos dois aplicativos. */

/** Atalho de `document.getElementById`. */
export const byId = (id) => document.getElementById(id);

/** Cria um elemento com classe e texto (opcionais). O texto entra como `textContent`, nunca como HTML. */
export function criar(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    return e;
}

/** Baixa `conteudo` (texto ou bytes) como arquivo `nome`. */
export function baixarArquivo(nome, conteudo, tipo = 'application/octet-stream') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/**
 * Faz o <dialog> fechar ao clicar no fundo escurecido (fora da caixa). Só fecha se o clique começou e terminou no
 * fundo: selecionar texto em um campo e soltar fora não fecha.
 */
export function fecharPeloFundo(dlg) {
    let pressionado = false;
    dlg.addEventListener('mousedown', (e) => { pressionado = e.target === dlg; });
    dlg.addEventListener('click', (e) => { if (e.target === dlg && pressionado) dlg.close(); });
}

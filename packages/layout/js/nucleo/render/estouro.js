/**
 * Marca (`.estouro`) os blocos cujo conteúdo não cabe na caixa fixa e devolve os ids deles.
 * Só olha blocos com conteúdo (`.bk-in`, legenda e mapa); quadros cinzas não estouram.
 */
export function marcarEstouros(raiz) {
    const ids = [];
    raiz.querySelectorAll('.bk[data-bloco]').forEach(el => {
        const dentro = el.querySelector('.bk-in') || el.querySelector('.mf');
        const estoura = !!dentro && !el.classList.contains('ph') && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
        el.classList.toggle('estouro', estoura);
        if (estoura) ids.push(el.dataset.bloco);
    });
    return [...new Set(ids)];
}

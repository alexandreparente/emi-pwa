/**
 * Ciclo de leitura da imagem de um mapa (im.url, im.lugar, im.chave, im.carregando, im.erro), usado por imagens/carregar.js.
 * A imagem lida (URL de blob) vale só para o lugar em que foi reprojetada: o quadro do mapa em UTM, a zona e o hemisfério.
 * Se o quadro muda de lugar (outra feição, em outro município), a imagem antiga sai na hora, em vez de continuar desenhada
 * fora da sua posição enquanto a nova é lida ou quando a imagem não cobre o novo quadro (a leitura falha).
 * Funções puras sobre o objeto da imagem; `revogar` libera uma URL de blob (URL.revokeObjectURL no navegador).
 */

/** Lugar de um quadro: caixa UTM (m), zona e hemisfério */
export const lugarDoQuadro = (q, zona, sul) => [q.x0, q.y0, q.x1, q.y1, zona, !!sul].join('|');

/** Começa a leitura `chave` para `lugar`: a imagem de outro lugar é descartada; a do mesmo lugar fica até a nova chegar */
export function iniciarLeitura(im, chave, lugar, revogar) {
    if (im.url && im.lugar !== lugar) { revogar(im.url); im.url = ''; im.lugar = ''; }
    im.carregando = chave; im.erro = ''; im.foraDaArea = false;
}

/** A leitura `chave` terminou com `url`. Se outra começou depois, esta é descartada. Devolve true se a imagem mudou */
export function concluirLeitura(im, chave, lugar, url, revogar) {
    if (im.carregando !== chave) { revogar(url); return false; }
    if (im.url && im.url !== url) revogar(im.url);
    im.url = url; im.lugar = lugar; im.chave = chave; im.carregando = '';
    return true;
}

/**
 * A leitura `chave` falhou com o erro `e`: o mapa fica sem imagem e com a mensagem; `foraDaArea` marca a imagem que não
 * cobre o quadro (erro com e.foraDaArea, de nucleo/raster/cog.js), para o aviso e a lista do card Imagens. Devolve true se valeu
 */
export function falharLeitura(im, chave, e, revogar) {
    if (im.carregando !== chave) return false;
    if (im.url) revogar(im.url);
    im.url = ''; im.lugar = ''; im.chave = chave; im.carregando = '';
    im.erro = (e && e.message) || String(e); im.foraDaArea = !!(e && e.foraDaArea);
    return true;
}

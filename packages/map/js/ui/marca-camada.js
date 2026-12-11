import { criar } from '#interface/componentes/dom.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';

/**
 * Marca de uma camada, antes do nome (na lista de camadas e na barra de pesquisa): o ícone square na cor da camada
 * (vetorial e trilha) ou, sem cor, o ícone de imagem (GeoPDF, GeoTIFF). O estilo é o de .camada-marca (css/app.css).
 * Recebe: a cor (CSS) ou null. Devolve: o elemento <span>.
 */
export function marcaCamada(cor) {
    if (!cor) { const m = criar('span', 'camada-marca camada-marca-imagem'); m.innerHTML = iconeHtml('image'); return m; }
    const m = criar('span', 'camada-marca');
    m.innerHTML = iconeHtml('square');
    m.style.setProperty('--camada-cor', cor);
    return m;
}

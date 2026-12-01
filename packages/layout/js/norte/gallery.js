import { NORTES, norteUrl } from '../catalogos/nortes.js';
import { selectGalleryNorte } from './norte.js';
import { iniciarGaleria } from '../editores/galeria/galeria.js';
import { state } from '../nucleo/estado.js';

export function initNorteGallery() {
    iniciarGaleria({
        dialogo: 'norte-gallery', grade: 'norte-gallery-grid', abrir: 'norte-gallery-btn', fechar: 'norte-gallery-close',
        itens: () => NORTES.map(n => ({ id: n.id, nome: n.name, src: norteUrl(n) })),
        selecionado: (id) => { const p = state.norte; return !!(p && p.kind === 'gallery' && p.id === id); },
        escolher: selectGalleryNorte,
        erro: 'Não foi possível aplicar a seta',
        vazio: 'Nenhuma seta cadastrada.',
        rotulo: 'Setas de norte',
    });
}

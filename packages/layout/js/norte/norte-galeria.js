import { NORTES, norteUrl } from '../catalogos/nortes.js';
import { selectGalleryNorte } from './norte.js';
import { iniciarGaleria } from '#modulos/editores/galeria/galeria.js';
import { userCatalog } from '../persistencia/itens-usuario.js';
import { arranjar } from '../persistencia/padroes.js';
import { svgToDataUrl } from '#nucleo/util/svg.js';
import { state } from '../nucleo/aplicativo-estado.js';

/** Setas do catálogo e as que o usuário salvou em Configurações > Setas de Norte (marcadas com *), na ordem e sem as ocultas de lá */
const itens = () => arranjar('nortes', [
    ...NORTES.map(n => ({ id: n.id, nome: n.name, src: norteUrl(n) })),
    ...userCatalog().nortes.map(n => ({ id: n.id, nome: n.name + ' *', src: svgToDataUrl(n.svg) })),
], i => i.id);

/** Galeria de setas de norte: escolher uma a aplica ao layout */
export function initNorteGallery() {
    iniciarGaleria({
        dialogo: 'norte-gallery', grade: 'norte-gallery-grid', abrir: 'norte-gallery-btn', fechar: 'norte-gallery-close',
        itens,
        selecionado: (id) => { const p = state.norte; return !!(p && ((p.kind === 'gallery' && p.id === id) || p.userId === id)); },
        escolher: selectGalleryNorte,
        erro: 'Não foi possível aplicar a seta',
        vazio: 'Nenhuma seta cadastrada. Cadastre em Configurações &gt; <a href="#" data-config="nortes">Setas de Norte</a>.',
        rotulo: 'Setas de norte',
    });
}

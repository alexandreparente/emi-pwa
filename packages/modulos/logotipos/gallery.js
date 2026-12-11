import { LOGOS, logoUrl } from '#plataforma/catalogos/logotipos.js';
import { selectGalleryLogo } from './logo.js';
import { arranjar, userCatalog } from '#nucleo/util/portas.js';
import { svgToDataUrl } from '#nucleo/util/svg.js';
import { iniciarGaleria } from '../editores/galeria/galeria.js';

/** Logotipos do catálogo e os que o usuário salvou em Configurações (marcados com *), na ordem e sem os ocultos de lá */
const itens = () => arranjar('logos', [
    ...LOGOS.map(l => ({ id: l.id, nome: l.name, src: logoUrl(l) })),
    ...userCatalog().logos.map(l => ({ id: l.id, nome: l.name + ' *', src: svgToDataUrl(l.svg) })),
], i => i.id);

/** Galeria de logotipos, comum aos dois aplicativos. Escolher um apenas o seleciona (miniatura); `estado` é o estado do app */
export function initGallery(estado) {
    iniciarGaleria({
        dialogo: 'logo-gallery', grade: 'logo-gallery-grid', abrir: 'logo-gallery-btn', fechar: 'logo-gallery-close',
        itens,
        selecionado: (id) => { const p = estado.logoPending; return !!(p && ((p.kind === 'gallery' && p.id === id) || p.userId === id)); },
        escolher: selectGalleryLogo,
        erro: 'Não foi possível aplicar o logotipo',
        vazio: 'Nenhuma imagem cadastrada. Cadastre em Configurações &gt; <a href="#" data-config="logos">Logotipos</a>.',
        rotulo: 'Logotipos',
    });
}

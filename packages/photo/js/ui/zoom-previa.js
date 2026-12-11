import { createZoom } from '#interface/ui/zoom.js';
import { rpPages, rpView } from './elementos.js';
import { state } from '../nucleo/aplicativo-estado.js';

/** Zoom da pré-visualização do relatório (a mecânica é do compartilhado: ui/zoom.js) */
export const zoom = createZoom({
    viewport: rpView, pages: rpPages,
    levelLabel: document.getElementById('rp-zoom-level'), getWidthMm: () => state.reportDims.w
});

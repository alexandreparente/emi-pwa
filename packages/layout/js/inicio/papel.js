/**
 * Seções que desenham o papel: logotipos, seta de norte, escala gráfica, decorações, configurações gerais, medidas e temas.
 */
import { initDecoracoes } from '../ui/decoracoes.js';
import { initLegendaColunas } from '../ui/legenda-colunas.js';
import { initLogo } from '#modulos/logotipos/logo.js';
import { initEscala } from '../ui/escala.js';
import { initNorte } from '../norte/norte.js';
import { initNorteGallery } from '../norte/norte-galeria.js';
import { initGeral } from '../ui/geral.js';
import { initMedidas } from '../ui/medidas.js';
import { initTemas } from '../ui/aparencia.js';
import { initGallery } from '#modulos/logotipos/logotipos-galeria.js';
import { atualizarEscala } from '../ui/tela-estado.js';
import { state } from '../nucleo/aplicativo-estado.js';

export async function initPapel(agendar) {
    initGallery(state);
    initLogo(state, agendar, { ordenar: true });
    initNorte(agendar);
    initNorteGallery();
    initEscala(agendar);
    initDecoracoes(agendar);
    initLegendaColunas(agendar);
    await initGeral(() => { atualizarEscala(); agendar(); });
    await initMedidas(agendar);
    initTemas(agendar);
}

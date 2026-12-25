import { CircleStyle, Fill, MultiPoint, Stroke, Style } from '../../vendor/ol/ol.min.js';
import { DESENHO_PADRAO } from '../nucleo/desenho-opcoes.js';
import { meiosDe, verticesDe } from './prototipo-geometria.js';

/** Protótipo com OpenLayers: estilos do desenho, nas cores e medidas que a edição do app usa hoje (edicao/edicao-camada.js) */
const BRANCO = '#ffffff', { cor: COR, corSelecao: COR_SEL } = DESENHO_PADRAO;
const translucida = (cor, alfa) => cor + Math.round(alfa * 255).toString(16).padStart(2, '0');
const circulo = (radius, fundo, borda) => new CircleStyle({ radius, fill: new Fill({ color: fundo }), stroke: new Stroke({ color: borda, width: 2 }) });
const traco = (cor, width, alfa) => ({ stroke: new Stroke({ color: cor, width }), fill: new Fill({ color: translucida(cor, alfa) }), image: circulo(7, cor, BRANCO) });

export const ESTILO_CAMADA = new Style(traco(COR, 2, 0.25));
export const ESTILO_ALCA = new Style({ image: circulo(8, COR_SEL, BRANCO) });

const vertices = (image) => new Style({ image, geometry: (f) => new MultiPoint(verticesDe(f.getGeometry())) });
const base = new Style(traco(COR_SEL, 3, 0.2));
const pontosDoMeio = new Style({ image: circulo(4, COR_SEL, BRANCO), geometry: (f) => new MultiPoint(meiosDe(f.getGeometry())) });

export const ESTILO_SELECAO = [base, pontosDoMeio, vertices(circulo(6, BRANCO, COR_SEL))];
/** Excluir vértice: só os vértices, sem os pontos do meio */
export const ESTILO_EXCLUIR = [base, vertices(circulo(7, BRANCO, COR_SEL))];
/** Traçado em andamento: o polígono, a linha e os vértices já marcados */
export const ESTILO_TRACADO = [ESTILO_CAMADA, new Style({ image: circulo(4, BRANCO, COR), geometry: (f) => (f.getGeometry().getType() === 'Polygon' ? new MultiPoint(verticesDe(f.getGeometry())) : null) })];

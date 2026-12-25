import { GeoJSON, MultiPoint } from '../../vendor/ol/ol.min.js';
import { linha } from '../nucleo/edicao/jsts.js';
import { validarPoligono } from '../nucleo/edicao/validar.js';

/**
 * Protótipo com OpenLayers: conversão entre a feição do mapa (Web Mercator) e a do app (GeoJSON em graus, 9 casas), as alças
 * da feição selecionada (vértices e pontos do meio) e as conferências de borda cruzada, que o OpenLayers não tem (JSTS).
 */
const formato = new GeoJSON({ dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' });
const PRECISAO = { decimals: 9 };

export const lerFeicoes = (features) => formato.readFeatures({ type: 'FeatureCollection', features });
export const geometriaDe = (feicao) => formato.writeGeometryObject(feicao.getGeometry(), PRECISAO);
export const feicaoDe = (feicao) => formato.writeFeatureObject(feicao, PRECISAO);
export const lerGeometria = (g) => formato.readGeometry(g);

/** Sequências de vértices da geometria do mapa: [{ pontos, fechado }]; no anel, sem o ponto repetido do fechamento */
function trechos(g) {
    const c = g.getCoordinates(), anel = (a) => ({ pontos: a.slice(0, -1), fechado: true }), aberta = (pontos) => ({ pontos, fechado: false });
    return { Polygon: () => c.map(anel), MultiPolygon: () => c.flat(1).map(anel), LineString: () => [aberta(c)], MultiLineString: () => c.map(aberta) }[g.getType()]?.() || [];
}

export const verticesDe = (g) => trechos(g).flatMap(t => t.pontos);

export function meiosDe(g) {
    return trechos(g).flatMap(({ pontos, fechado }) => pontos.flatMap((p, i) => {
        const q = pontos[i + 1] || (fechado ? pontos[0] : null);
        return q ? [[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]] : [];
    }));
}

/** Pontos do mapa → [lon, lat] */
const emGraus = (pontos) => formato.writeGeometryObject(new MultiPoint(pontos), PRECISAO).coordinates;

/** O traçado aberto cruza a si mesmo? (pontos no sistema do mapa) */
export const tracadoCruza = (pontos) => pontos.length > 3 && !linha({ type: 'LineString', coordinates: emGraus(pontos) }).isSimple();

/** Erro do polígono que o traçado formaria ao fechar (nucleo/edicao/validar.js), ou null */
export function erroAoFechar(pontos) {
    const g = emGraus(pontos);
    return validarPoligono({ type: 'Polygon', coordinates: [[...g, g[0]]] });
}

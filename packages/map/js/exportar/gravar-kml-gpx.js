import { KML } from '#nucleo/vendor/ol-kml/ol-kml.min.js';
import { Feature, Fill, GeoJSON, GeometryCollection, GPX, MultiLineString, Stroke, Style } from '../../vendor/ol/ol.min.js';
import { atributos, trechosTrilha } from '../nucleo/exportar-regras.js';
import { geometriaExportada, ROTULO_TIPO } from '../nucleo/camadas-regras.js';
import { ehMultipla, partesDe } from '../nucleo/geo/feicoes.js';

/**
 * Gravação de uma camada em KML e da trilha do GPS em GPX, em WGS84, pelos formatos do OpenLayers (precisam do navegador: usam o
 * DOM). Os atributos e as medidas são os do GeoJSON exportado (nucleo/exportar-regras.js). Devolvem o texto do arquivo.
 * Camada: nucleo/camadas-regras.js; trilha = [{ lat, lon, alt, precisao, t, inicio? }].
 */
const geojson = new GeoJSON();
const ESTILO = new Style({ stroke: new Stroke({ color: [255, 165, 0, 1], width: 2 }), fill: new Fill({ color: [255, 165, 0, 0.252] }) });
const texto = (no) => '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(no) + '\n';

/** Geometria do OpenLayers; as linhas acompanham o relevo no Google Earth (tessellate), também dentro de uma múltipla */
function geometriaKml(g) {
    const partes = partesDe(g).map(p => {
        const parte = geojson.readGeometry(p);
        if (p.type === 'LineString') parte.set('tessellate', true);
        return parte;
    });
    return ehMultipla(g) ? new GeometryCollection(partes) : partes[0];
}

/**
 * KML da camada (nome da feição = o nome dado ou o tipo e o número). O OpenLayers grava os atributos em ordem alfabética e
 * trata alguns nomes como campos do KML (address, open, visibility...): cada coluna vai com um número na frente, que sai no fim.
 */
export function paraKml(camada, medidor) {
    const cont = { poligono: 0, linha: 0, ponto: 0 };
    const feicoes = camada.feicoes.map(f => {
        const { tipo, atributos: a } = atributos(f, camada.campos, medidor);
        const o = new Feature({ geometry: geometriaKml(geometriaExportada(camada.tipo, f.geometry)), name: a.nome || `${ROTULO_TIPO[tipo]} ${++cont[tipo]}` });
        if (a.observacao) o.set('description', a.observacao);
        Object.entries(a).forEach(([k, v], i) => { if (v !== '') o.set(String(i).padStart(4, '0') + k, v); });
        if (tipo !== 'ponto') o.setStyle(ESTILO);
        return o;
    });
    const kml = new KML().writeFeaturesNode(feicoes);
    for (const d of kml.getElementsByTagName('Data')) d.setAttribute('name', d.getAttribute('name').slice(4));
    return texto(kml);
}

/** GPX 1.1 da trilha: um trk, um trkseg por trecho, com altitude (se houver) e hora de cada ponto */
export function paraGpx(trilha, nome = 'Trilha EMIMap') {
    // no OpenLayers, altitude 0 ou ausente repete a do ponto anterior: a ausente vai como undefined, e o 0, como objeto
    const altitude = (v) => (Number.isFinite(v) ? Object(Math.round(v * 10) / 10) : undefined);
    const linhas = trechosTrilha(trilha).map(t => t.map(p => [p.lon, p.lat, altitude(p.alt), p.t / 1000]));
    const gpx = new GPX().writeFeaturesNode([new Feature({ geometry: new MultiLineString(linhas, 'XYZM'), name: nome })]);
    gpx.setAttribute('creator', 'EMIMap');
    return texto(gpx);
}

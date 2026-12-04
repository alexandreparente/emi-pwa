import { jsts, linha, paraGeoJson, poligono } from './jsts.js';

/**
 * Divide um polígono por uma linha (feita no JSTS, em Albers): a borda do polígono e a linha são unidas (o que as corta nos
 * cruzamentos) e o Polygonizer refaz as faces; ficam as que estão dentro do polígono original. Os furos continuam furos.
 * As pontas da linha são esticadas em PROLONGA metros, para que uma linha que termina sobre a borda (ou quase) também corte.
 * Recebe: geometria GeoJSON Polygon e LineString. Devolve: lista de GeoJSON Polygon (2 ou mais), da maior para a menor.
 * Lança Error (mensagem para o usuário) se a linha não atravessa o polígono.
 */
const PROLONGA = 0.5;

/** Estica a primeira e a última ponta da linha JSTS */
function prolongar(l) {
    const c = l.getCoordinates().map(p => p.copy());
    if (c.length < 2) return l;
    const estica = (a, b) => {   // move a para longe de b
        const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
        if (d > 0) { a.x += dx / d * PROLONGA; a.y += dy / d * PROLONGA; }
    };
    estica(c[0], c[1]);
    estica(c[c.length - 1], c[c.length - 2]);
    return l.getFactory().createLineString(c);
}

export function dividirPoligono(geomPoligono, geomLinha) {
    const J = jsts();
    const p = poligono(geomPoligono);
    if (!p.isValid()) throw new Error('O polígono é inválido (o contorno cruza a si mesmo): corrija os vértices antes de dividir.');
    const l = prolongar(linha(geomLinha));
    const pz = new J.operation.polygonize.Polygonizer();
    pz.add(p.getBoundary().union(l));
    const partes = pz.getPolygons().toArray()
        .filter(f => f.getArea() > 1e-6 && p.contains(f.getInteriorPoint()))
        .sort((a, b) => b.getArea() - a.getArea());
    if (partes.length < 2) throw new Error('A linha precisa atravessar o polígono de um lado a outro.');
    return partes.map(paraGeoJson);
}

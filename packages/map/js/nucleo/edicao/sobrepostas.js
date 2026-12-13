import { jsts, paraGeoJson, poligono } from './jsts.js';

/**
 * Separar feições sobrepostas (JSTS, em Albers): dois polígonos que se sobrepõem viram três, a parte só do primeiro (A sem
 * B), a parte só do segundo (B sem A) e a área comum (A e B). Antes, o segundo é encaixado nos vértices do primeiro a até
 * ENCAIXE metros (GeometrySnapper, como em unir.js), para que as bordas dos pedaços coincidam; pedaços menores que
 * AREA_MINIMA m² (lascas do encaixe) saem.
 *   separarSobrepostas(a, b) → { soA, soB, comum }: GeoJSON Polygon ou MultiPolygon; soA ou soB é null quando um polígono
 *     fica todo dentro do outro (o resultado então tem dois polígonos).
 * Lança Error (mensagem para o usuário) se os polígonos não se sobrepõem ou se são iguais.
 */
const ENCAIXE = 0.05;
const AREA_MINIMA = 0.01;

export function separarSobrepostas(ga, gb) {
    const J = jsts();
    const [a, b] = J.operation.overlay.snap.GeometrySnapper.snap(poligono(ga), poligono(gb), ENCAIXE);
    const limpo = (g) => {
        const partes = Array.from({ length: g.getNumGeometries() }, (_, i) => g.getGeometryN(i)).filter(p => p.getGeometryType() === 'Polygon' && p.getArea() >= AREA_MINIMA);
        return partes.length ? paraGeoJson(new J.geom.GeometryFactory().createMultiPolygon(partes)) : null;
    };
    const comum = limpo(a.intersection(b));
    if (!comum) throw new Error('Os polígonos não se sobrepõem.');
    const soA = limpo(a.difference(b)), soB = limpo(b.difference(a));
    if (!soA && !soB) throw new Error('Os polígonos são iguais: não há o que separar.');
    return { soA, soB, comum };
}

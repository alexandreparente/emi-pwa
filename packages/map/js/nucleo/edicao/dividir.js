import { jsts, linha, linhaParaGeoJson, paraGeoJson, poligono } from './jsts.js';
import { juntarPartes, partesDe } from '../geo/feicoes.js';

/**
 * Dividir por uma linha de corte (JSTS, em Albers). As pontas da linha de corte são esticadas em PROLONGA metros, para que
 * uma linha que termina sobre a borda (ou quase) também corte.
 *  - dividirPoligono(Polygon, corte): a borda do polígono e a linha são unidas (o que as corta nos cruzamentos) e o
 *    Polygonizer refaz as faces; ficam as que estão dentro do polígono original. Os furos continuam furos.
 *    Devolve: lista de GeoJSON Polygon (2 ou mais), da maior para a menor.
 *  - dividirLinha(LineString, corte): a linha se parte em cada ponto em que a linha de corte a cruza (LengthIndexedLine);
 *    num trecho em que as duas se sobrepõem, nas duas pontas dele. Devolve: lista de GeoJSON LineString (2 ou mais), na
 *    ordem da linha.
 *  - dividirFeicao(geometria, corte): Polygon, MultiPolygon, LineString ou MultiLineString. Só as partes que a linha
 *    atravessa se dividem. Como no QGIS (Dividir feições), a feição original fica com o maior pedaço de cada parte
 *    atravessada (maior área; na linha, maior comprimento) e com as partes não atravessadas, na ordem dela; os outros
 *    pedaços viram feições novas. Assim, cortar uma parte de um multipolígono não desfaz a feição: só o pedaço recortado sai.
 *    Devolve { fica: geometria da original (simples com uma parte, múltipla com duas ou mais), novos: [geometria simples],
 *    pedacos: [geometria simples] (todos os pedaços das partes atravessadas, para as medidas), intactas: número de partes
 *    não atravessadas }.
 * Recebe geometrias GeoJSON; a linha de corte é uma LineString. Lança Error (mensagem para o usuário) se a linha não
 * atravessa nenhuma parte, ou se a parte atravessada é um polígono inválido.
 */
const PROLONGA = 0.5;
/** Menor pedaço aceito (m de comprimento; m² de área) */
const MINIMO = 1e-3;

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

const INVALIDO = 'O polígono é inválido (o contorno cruza a si mesmo): corrija os vértices antes de dividir.';

/** Pedaços de um Polygon GeoJSON cortado pela linha JSTS (já esticada), ou null se ela não o atravessa */
function pedacosPoligono(geom, corte) {
    const J = jsts();
    const p = poligono(geom);
    if (!p.isValid()) throw new Error(INVALIDO);
    const pz = new J.operation.polygonize.Polygonizer();
    pz.add(p.getBoundary().union(corte));
    const partes = pz.getPolygons().toArray()
        .filter(f => f.getArea() > MINIMO && p.contains(f.getInteriorPoint()))
        .sort((a, b) => b.getArea() - a.getArea());
    return partes.length < 2 ? null : partes.map(paraGeoJson);
}

/** Pedaços de uma LineString GeoJSON cortada pela linha JSTS (já esticada), ou null se ela não a cruza */
function pedacosLinha(geom, corte) {
    const J = jsts();
    const l = linha(geom);
    const inter = l.intersection(corte);
    const pontos = [];
    for (let i = 0; i < inter.getNumGeometries(); i++) {
        const g = inter.getGeometryN(i);
        if (g.isEmpty()) continue;
        if (g.getGeometryType() === 'Point') pontos.push(g.getCoordinate());
        else { const c = g.getCoordinates(); pontos.push(c[0], c[c.length - 1]); }   // trecho sobreposto: as duas pontas
    }
    const idx = new J.linearref.LengthIndexedLine(l), total = l.getLength();
    const marcos = pontos.map(c => idx.indexOf(c)).filter(m => m > MINIMO && m < total - MINIMO).sort((a, b) => a - b)
        .filter((m, i, a) => i === 0 || m - a[i - 1] > MINIMO);
    if (!marcos.length) return null;
    const limites = [0, ...marcos, total];
    return limites.slice(1).map((b, i) => idx.extractLine(limites[i], b)).filter(g => g.getLength() > MINIMO).map(linhaParaGeoJson);
}

const NAO_ATRAVESSA = { Polygon: 'A linha precisa atravessar o polígono de um lado a outro.', LineString: 'A linha de corte precisa cruzar a linha.' };

export function dividirPoligono(geomPoligono, geomLinha) {
    const r = pedacosPoligono(geomPoligono, prolongar(linha(geomLinha)));
    if (!r) throw new Error(NAO_ATRAVESSA.Polygon);
    return r;
}

export function dividirLinha(geomLinha, geomCorte) {
    const r = pedacosLinha(geomLinha, prolongar(linha(geomCorte)));
    if (!r) throw new Error(NAO_ATRAVESSA.LineString);
    return r;
}

/** Tamanho de uma parte simples, para escolher o maior pedaço: área do polígono, comprimento da linha (m², m em Albers) */
const tamanho = (g) => (g.type === 'Polygon' ? poligono(g).getArea() : linha(g).getLength());

export function dividirFeicao(geom, geomCorte) {
    const corte = prolongar(linha(geomCorte));
    const partes = partesDe(geom);
    const tipo = partes[0].type;
    if (!NAO_ATRAVESSA[tipo]) throw new Error('Só polígonos e linhas se dividem.');
    const ficam = [], novos = [], pedacos = [];
    let intactas = 0;
    partes.forEach(parte => {
        const r = tipo === 'Polygon' ? pedacosPoligono(parte, corte) : pedacosLinha(parte, corte);
        if (!r) { ficam.push(parte); intactas++; return; }
        const t = r.map(tamanho), maior = t.indexOf(Math.max(...t));
        pedacos.push(...r);
        ficam.push(r[maior]);   // o maior pedaço fica no lugar da parte
        novos.push(...r.filter((_, i) => i !== maior));
    });
    if (!novos.length) throw new Error(partes.length > 1 ? (tipo === 'Polygon' ? 'A linha precisa atravessar uma das partes de um lado a outro.' : 'A linha de corte precisa cruzar uma das partes.') : NAO_ATRAVESSA[tipo]);
    return { fica: juntarPartes(ficam), novos, pedacos, intactas };
}

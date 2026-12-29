/* Buffer em metros (Node; nucleo/edicao/buffer.js, JSTS numa projeção azimutal equidistante): ponto, linha, polígono e
 * feição múltipla e um lado só da linha, conferidos pela distância geodésica (GeographicLib) e pela área; distância inválida recusada. */
const { afirmar, modulo } = require('../lib');

module.exports = {
    nome: 'Buffer: distância geodésica dos vértices, área de ponto, linha, polígono e multiponto, distância inválida',
    async run() {
        const { bufferMetros } = await modulo('js/nucleo/edicao/buffer.js');
        const { distanciaM } = await modulo('base/nucleo/geo/geodesia.js');
        const { medir } = await modulo('js/nucleo/geo/feicoes.js');
        const { deAlbers, paraAlbers } = await modulo('base/nucleo/geo/geometria.js');
        const area = (g) => medir(g).areaM2;
        const centro = [-47.9, -15.8];

        // ponto: todo vértice fica a 100 m do centro (geodésico); área do polígono de 64 lados ≈ π r²
        const p = bufferMetros({ type: 'Point', coordinates: centro }, 100);
        afirmar.igual(p.type, 'Polygon', 'ponto vira polígono');
        const dist = p.coordinates[0].map(([lon, lat]) => distanciaM([centro[1], centro[0]], [lat, lon]));
        afirmar.ok(dist.every(d => Math.abs(d - 100) < 0.01), `vértices a 100 m (${Math.min(...dist).toFixed(3)} a ${Math.max(...dist).toFixed(3)})`);
        afirmar.perto(area(p), 64 / 2 * 100 * 100 * Math.sin(2 * Math.PI / 64), 0.002, 'área do buffer do ponto');
        // longe do Equador e com distância grande, a distância continua exata
        const sul = bufferMetros({ type: 'Point', coordinates: [-52, -32] }, 20000);
        const dSul = sul.coordinates[0].map(([lon, lat]) => distanciaM([-32, -52], [lat, lon]));
        afirmar.ok(dSul.every(d => Math.abs(d - 20000) < 0.5), 'raio de 20 km a 32° S');

        // linha reta de ~1 km (L geodésico): área = 2·d·L + π·d²
        const [x0, y0] = paraAlbers([-7.1, -34.9]);
        const ll = (pts) => pts.map(([x, y]) => { const [lat, lon] = deAlbers([x0 + x, y0 + y]); return [lon, lat]; });
        const l = bufferMetros({ type: 'LineString', coordinates: ll([[0, 0], [1000, 0]]) }, 10);
        const [a0, a1] = ll([[0, 0], [1000, 0]]), L = distanciaM([a0[1], a0[0]], [a1[1], a1[0]]);
        afirmar.perto(area(l) / (2 * 10 * L + Math.PI * 100), 1, 0.002, 'área do buffer da linha');
        // um lado só: linha para o leste, a esquerda é o norte e a direita, o sul; área = d·L, sem as pontas; invertida, troca
        const leste = { type: 'LineString', coordinates: ll([[0, 0], [1000, 0]]) }, oeste = { type: 'LineString', coordinates: ll([[1000, 0], [0, 0]]) };
        const lado = (g, qual) => {
            const b = bufferMetros(g, 10, undefined, qual), ys = (b.type === 'Polygon' ? [b.coordinates] : b.coordinates).flat(2).map(([lon, lat]) => paraAlbers([lat, lon])[1] - y0);
            return { area: area(b) / (10 * L), y: [Math.min(...ys), Math.max(...ys)].map(Math.round) };
        };
        for (const [nome, g, qual, y] of [['leste, esquerda', leste, 'esquerda', [0, 10]], ['leste, direita', leste, 'direita', [-10, 0]], ['oeste, esquerda', oeste, 'esquerda', [-10, 0]], ['oeste, direita', oeste, 'direita', [0, 10]]]) {
            const r = lado(g, qual);
            afirmar.igual(r.y.map(v => v + 0), y, `lado do buffer (${nome})`);
            afirmar.perto(r.area, 1, 0.002, `área de um lado só (${nome})`);
        }
        const dupla = { type: 'MultiLineString', coordinates: [ll([[0, 0], [1000, 0]]), ll([[0, 500], [1000, 500]])] };
        afirmar.perto(area(bufferMetros(dupla, 10, undefined, 'esquerda')) / (2 * 10 * L), 1, 0.002, 'multilinha: um lado de cada parte');
        // no ponto e no polígono não há lado
        for (const g of [{ type: 'Point', coordinates: centro }, { type: 'Polygon', coordinates: [ll([[0, 0], [100, 0], [100, 100], [0, 0]])] }])
            afirmar.igual(bufferMetros(g, 10, undefined, 'direita'), bufferMetros(g, 10), `${g.type}: sempre em volta`);
        // polígono convexo (quadrado) com 10 m: A + P·d + π·d²
        const quad = { type: 'Polygon', coordinates: [ll([[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]])] };
        const m = medir(quad);
        afirmar.perto(area(bufferMetros(quad, 10)) / (m.areaM2 + m.perimetroM * 10 + Math.PI * 100), 1, 0.002, 'área do buffer do polígono');
        // dois pontos distantes: multipolígono; próximos: um polígono só
        const longe = bufferMetros({ type: 'MultiPoint', coordinates: ll([[0, 0], [500, 0]]) }, 50);
        const perto = bufferMetros({ type: 'MultiPoint', coordinates: ll([[0, 0], [60, 0]]) }, 50);
        afirmar.igual([longe.type, longe.coordinates.length, perto.type], ['MultiPolygon', 2, 'Polygon'], 'multiponto: partes separadas ou unidas');

        // projeção do buffer (Configurações > Cálculos): UTM do fuso (fator 0,9996 a 1,0010) e EPSG digitado; a definição
        // inválida é recusada com o motivo
        const pt = { type: 'Point', coordinates: centro };
        const raio = (g) => { const ds = g.coordinates[0].map(([lon, lat]) => distanciaM([centro[1], centro[0]], [lat, lon])); return [Math.min(...ds), Math.max(...ds)]; };
        const [u0, u1] = raio(bufferMetros(pt, 100, { projecao: 'utm', def: '' }));
        afirmar.ok(u0 > 99.8 && u1 < 100.2 && u1 - u0 < 0.2, `UTM: vértices a ~100 m (${u0.toFixed(3)} a ${u1.toFixed(3)})`);
        const [e0, e1] = raio(bufferMetros(pt, 100, { projecao: 'outra', def: 'EPSG:31983' }));
        afirmar.ok(Math.abs(e0 - u0) < 0.001 && Math.abs(e1 - u1) < 0.001, 'EPSG:31983 = UTM do fuso 23S');
        let motivo = '';
        try { bufferMetros(pt, 100, { projecao: 'outra', def: 'EPSG:4674' }); } catch (e) { motivo = e.message; }
        afirmar.ok(/geográfico|não está entre/.test(motivo), 'projeção em graus recusada: ' + motivo);

        for (const [d, re] of [[0, /maior que zero/], [-5, /maior que zero/], ['abc', /maior que zero/], [200000, /máxima/]]) {
            let erro = '';
            try { bufferMetros({ type: 'Point', coordinates: centro }, d); } catch (e) { erro = e.message; }
            afirmar.ok(re.test(erro), `distância ${d} recusada: ${erro}`);
        }
    }
};

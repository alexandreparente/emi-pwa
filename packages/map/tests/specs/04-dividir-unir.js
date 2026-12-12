/* Edição (Node): dividir um polígono ou uma linha (simples ou múltiplos) por uma linha de corte, separar a parte de uma feição múltipla e unir polígonos vizinhos (JSTS em Albers), histórico de desfazer. */
const { afirmar, modulo } = require('../lib');

module.exports = {
    nome: 'Edição: dividir por linha (2 e 3 partes, furo, linha que não atravessa), dividir linha e feição múltipla, separar parte, unir vizinhos e desfazer/refazer',
    async run() {
        const { dividirPoligono } = await modulo('js/nucleo/edicao/dividir.js');
        const { unirPoligonos } = await modulo('js/nucleo/edicao/unir.js');
        const { contemPonto } = await modulo('js/nucleo/edicao/jsts.js');
        const { criarHistorico } = await modulo('js/nucleo/edicao/historico.js');
        const { medir } = await modulo('js/nucleo/geo/feicoes.js');
        const { deAlbers, paraAlbers } = await modulo('base/nucleo/geo/geometria.js');
        const [x0, y0] = paraAlbers([-7.1, -34.9]);
        const ll = (pts) => pts.map(([x, y]) => { const [lat, lon] = deAlbers([x0 + x, y0 + y]); return [lon, lat]; });
        const poli = (...aneis) => ({ type: 'Polygon', coordinates: aneis.map(a => { const c = ll(a); return [...c, c[0]]; }) });
        const linha = (pts) => ({ type: 'LineString', coordinates: ll(pts) });
        const area = (g) => medir(g).areaM2;
        const quadrado = poli([[0, 0], [100, 0], [100, 100], [0, 100]]);

        // corte reto ao meio, passando da borda
        const meio = dividirPoligono(quadrado, linha([[50, -10], [50, 110]]));
        afirmar.igual(meio.length, 2, 'duas partes');
        meio.forEach((p, i) => afirmar.perto(area(p), 5000, 0.05, `área da parte ${i + 1}`));
        // linha que termina exatamente na borda também corta (as pontas são esticadas)
        afirmar.igual(dividirPoligono(quadrado, linha([[30, 0], [30, 100]])).length, 2, 'linha de borda a borda');
        // zigue-zague que atravessa duas vezes: três partes
        const degrau = dividirPoligono(quadrado, linha([[20, -5], [20, 50], [80, 50], [80, 105]]));
        afirmar.igual(degrau.length, 2, 'linha em degrau: duas partes');
        afirmar.perto(area(degrau[0]) + area(degrau[1]), 10000, 0.1, 'degrau: a soma é a área original');
        const zz = dividirPoligono(quadrado, linha([[-5, 30], [105, 30], [105, 31], [-5, 70]]));
        afirmar.ok(zz.length >= 3, `zigue-zague: ${zz.length} partes`);
        afirmar.perto(zz.reduce((s, p) => s + area(p), 0), 10000, 0.1, 'a soma das partes é a área original');
        // furo continua furo
        const comFuro = poli([[0, 0], [100, 0], [100, 100], [0, 100]], [[40, 40], [60, 40], [60, 60], [40, 60]]);
        const partesFuro = dividirPoligono(comFuro, linha([[-5, 20], [105, 20]]));
        afirmar.perto(partesFuro.reduce((s, p) => s + area(p), 0), 9600, 0.1, 'divisão com furo mantém o furo');
        // linha que não atravessa
        let erro = '';
        try { dividirPoligono(quadrado, linha([[10, 10], [50, 50]])); } catch (e) { erro = e.message; }
        afirmar.ok(/atravessar/.test(erro), 'linha dentro do polígono é recusada: ' + erro);

        // linha: parte-se em cada cruzamento; a linha de corte que não cruza é recusada
        const { dividirLinha, dividirFeicao } = await modulo('js/nucleo/edicao/dividir.js');
        const reta = linha([[0, 0], [100, 0]]);
        const comp = (g) => medir(g).comprimentoM;
        const dois = dividirLinha(reta, linha([[40, -10], [40, 10]]));
        afirmar.igual(dois.map(g => g.type), ['LineString', 'LineString'], 'linha cortada uma vez: dois pedaços');
        afirmar.perto(comp(dois[0]) / comp(reta), 0.4, 0.001, 'primeiro pedaço: 40% da linha');
        afirmar.perto(comp(dois[0]) + comp(dois[1]), comp(reta), 0.01, 'a soma dos pedaços é o comprimento original');
        afirmar.igual(dividirLinha(reta, linha([[20, -10], [20, 10], [70, 10], [70, -10]])).length, 3, 'corte que cruza duas vezes: três pedaços');
        afirmar.igual(dividirLinha(reta, linha([[30, 5], [30, 0]])).length, 2, 'corte que termina sobre a linha também corta');
        erro = '';
        try { dividirLinha(reta, linha([[30, 5], [60, 5]])); } catch (e) { erro = e.message; }
        afirmar.ok(/cruzar a linha/.test(erro), 'corte que não cruza é recusado: ' + erro);

        // feição múltipla: só a parte atravessada se divide; a original fica com o maior pedaço dela e com as outras partes
        // (como no QGIS); os outros pedaços viram feições novas
        const qd = (x0, x1) => poli([[x0, 0], [x1, 0], [x1, 100], [x0, 100]]).coordinates;
        const tres = { type: 'MultiPolygon', coordinates: [qd(0, 100), qd(200, 300), qd(400, 500)] };
        const r1 = dividirFeicao(tres, linha([[250, -10], [250, 110]]));
        afirmar.igual(r1.pedacos.map(g => g.type), ['Polygon', 'Polygon'], 'multipolígono: a parte atravessada vira dois polígonos');
        r1.pedacos.forEach((g, i) => afirmar.perto(area(g), 5000, 0.05, `área do pedaço ${i + 1}`));
        afirmar.ok(r1.fica.type === 'MultiPolygon' && r1.fica.coordinates.length === 3 && r1.novos.length === 1 && r1.intactas === 2,
            'a original continua com três partes (as duas intactas e um pedaço); um pedaço novo: ' + r1.fica.type);
        afirmar.perto(area(r1.fica), 25000, 0.1, 'área da original: as partes intactas e o pedaço que ficou');
        const dupla = { type: 'MultiPolygon', coordinates: [qd(0, 100), qd(200, 300)] };
        const r2 = dividirFeicao(dupla, linha([[30, -10], [30, 110]]));
        afirmar.ok(r2.fica.type === 'MultiPolygon' && r2.fica.coordinates.length === 2 && r2.novos.length === 1,
            'duas partes, uma cortada: a original continua multipolígono (o maior pedaço e a parte intacta), não se desfaz');
        afirmar.perto(area({ type: 'Polygon', coordinates: r2.fica.coordinates[0] }), 7000, 0.1, 'fica o maior pedaço, no lugar da parte cortada');
        afirmar.igual(r2.fica.coordinates[1], dupla.coordinates[1], 'a parte intacta fica igual, na mesma posição');
        afirmar.perto(area(r2.novos[0]), 3000, 0.1, 'o pedaço menor sai como feição nova');
        const r3 = dividirFeicao(dupla, linha([[-10, 50], [310, 50]]));
        afirmar.ok(r3.pedacos.length === 4 && r3.novos.length === 2 && r3.fica.type === 'MultiPolygon' && r3.fica.coordinates.length === 2 && r3.intactas === 0,
            'a linha atravessa as duas partes: quatro pedaços, a original com um de cada parte');
        const simples = dividirFeicao(quadrado, linha([[30, -10], [30, 110]]));
        afirmar.ok(simples.pedacos.length === 2 && simples.novos.length === 1 && simples.fica.type === 'Polygon', 'polígono simples: a original fica com o maior pedaço');
        afirmar.perto(area(simples.fica), 7000, 0.1, 'polígono simples: o maior pedaço');
        erro = '';
        try { dividirFeicao(dupla, linha([[120, -10], [120, 110]])); } catch (e) { erro = e.message; }
        afirmar.ok(/uma das partes/.test(erro), 'linha entre as partes é recusada: ' + erro);
        const ml2 = { type: 'MultiLineString', coordinates: [ll([[0, 0], [100, 0]]), ll([[0, 50], [100, 50]])] };
        const r4 = dividirFeicao(ml2, linha([[30, -10], [30, 10]]));
        afirmar.ok(r4.pedacos.length === 2 && r4.novos.length === 1 && r4.fica.type === 'MultiLineString' && r4.fica.coordinates.length === 2,
            'multilinha: a original continua multilinha (o maior pedaço e a linha intacta)');
        afirmar.perto(comp({ type: 'LineString', coordinates: r4.fica.coordinates[0] }) / comp({ type: 'LineString', coordinates: ml2.coordinates[0] }), 0.7, 0.01, 'multilinha: fica o pedaço mais comprido (70%)');
        afirmar.perto(comp(r4.fica) + comp(r4.novos[0]), comp(ml2), 0.01, 'multilinha: o comprimento total se mantém');

        // separar: a parte i vira uma feição; o resto fica com as outras (simples, se sobrou uma)
        const { separarParte } = await modulo('js/nucleo/edicao/separar.js');
        const s1 = separarParte(tres, 1);
        afirmar.ok(s1.parte.type === 'Polygon' && JSON.stringify(s1.parte.coordinates) === JSON.stringify(tres.coordinates[1]) && s1.resto.type === 'MultiPolygon' && s1.resto.coordinates.length === 2, 'separar a parte do meio do multipolígono');
        afirmar.igual(separarParte(dupla, 0).resto.type, 'Polygon', 'sobra uma parte: volta a ser simples');
        afirmar.igual(separarParte({ type: 'MultiPoint', coordinates: [[-35, -7], [-35.1, -7]] }, 1), { parte: { type: 'Point', coordinates: [-35.1, -7] }, resto: { type: 'Point', coordinates: [-35, -7] } }, 'multiponto');
        erro = '';
        try { separarParte(quadrado, 0); } catch (e) { erro = e.message; }
        afirmar.ok(/múltipla/.test(erro), 'feição simples não se separa: ' + erro);

        // unir as duas metades volta ao quadrado, sem os vértices da antiga divisa
        const unido = unirPoligonos(meio);
        afirmar.perto(area(unido), 10000, 0.05, 'área da união');
        afirmar.ok(unido.coordinates[0].length <= 6, `vértices da união: ${unido.coordinates[0].length}`);
        // fresta de 2 cm é fechada; 1 m não
        const a = poli([[0, 0], [50, 0], [50, 100], [0, 100]]), b = poli([[50.02, 0], [100, 0], [100, 100], [50.02, 100]]), c = poli([[51, 0], [100, 0], [100, 100], [51, 100]]);
        afirmar.perto(area(unirPoligonos([a, b])), 10000, 3, 'fresta de 2 cm fechada');
        // separados (fresta de 1 m): multipolígono com as duas partes, a área somada; unir de novo com um vizinho de uma das
        // partes mantém duas partes; unir com a peça que preenche a fresta volta a um polígono só
        const multi = unirPoligonos([a, c]);
        afirmar.ok(multi.type === 'MultiPolygon' && multi.coordinates.length === 2, 'polígonos separados viram multipolígono: ' + multi.type);
        afirmar.perto(area(multi), 5000 + 4900, 3, 'área do multipolígono (soma das partes)');
        afirmar.ok(contemPonto(multi, ll([[75, 50]])[0]) && contemPonto(multi, ll([[25, 50]])[0]) && !contemPonto(multi, ll([[50.5, 50]])[0]), 'ponto dentro de cada parte do multipolígono, e não na fresta');
        const d = poli([[100, 0], [150, 0], [150, 100], [100, 100]]);
        const multi2 = unirPoligonos([multi, d]);
        afirmar.ok(multi2.type === 'MultiPolygon' && multi2.coordinates.length === 2, 'multipolígono unido a um vizinho de uma parte: ' + multi2.type + ' ' + multi2.coordinates.length);
        const fresta = poli([[50, 0], [51, 0], [51, 100], [50, 100]]);
        afirmar.igual(unirPoligonos([multi2, fresta]).type, 'Polygon', 'a peça da fresta une tudo num polígono');
        // validar o multipolígono: partes separadas são válidas; partes sobrepostas, não
        const { validarPoligono } = await modulo('js/nucleo/edicao/validar.js');
        afirmar.igual(validarPoligono(multi), null, 'multipolígono de partes separadas é válido');
        const sobre = { type: 'MultiPolygon', coordinates: [quadrado.coordinates, poli([[50, 50], [150, 50], [150, 150], [50, 150]]).coordinates] };
        afirmar.ok(validarPoligono(sobre), 'multipolígono com partes sobrepostas é inválido');

        // linhas: as que se encontram pelas pontas viram uma; separadas, multilinha
        const { unirLinhas } = await modulo('js/nucleo/edicao/unir.js');
        const l1 = linha([[0, 0], [50, 0]]), l2 = linha([[50, 0], [100, 20]]), l3 = linha([[0, 50], [100, 50]]);
        const seguida = unirLinhas([l1, l2]);
        afirmar.ok(seguida.type === 'LineString' && seguida.coordinates.length === 3, 'linhas que se encontram viram uma: ' + seguida.type);
        const ml = unirLinhas([l1, l3]);
        afirmar.ok(ml.type === 'MultiLineString' && ml.coordinates.length === 2, 'linhas separadas viram multilinha: ' + ml.type);
        afirmar.perto(medir(ml).comprimentoM, medir(l1).comprimentoM + medir(l3).comprimentoM, 0.01, 'comprimento da multilinha (soma das partes)');

        // camada lida de arquivo: as partes de um MultiPolygon (mesmo attrs) voltam a ser uma feição; o multiponto não
        const { camadaDaLeitura, aceita } = await modulo('js/nucleo/camadas-regras.js');
        const { parseGeoJson } = await modulo('base/nucleo/vector/readers.js');
        const lidas = parseGeoJson({ type: 'FeatureCollection', features: [
            { type: 'Feature', properties: { name: 'M' }, geometry: multi },
            { type: 'Feature', properties: { name: 'S' }, geometry: quadrado },
            { type: 'Feature', properties: { name: 'P' }, geometry: { type: 'MultiPoint', coordinates: [[-35, -7], [-35.1, -7]] } }] });
        const cam = camadaDaLeitura(lidas).feicoes;
        afirmar.igual(cam.map(f => f.properties.nome + ':' + f.geometry.type), ['M:MultiPolygon', 'S:Polygon', 'P:Point', 'P:Point'], 'leitura: multipolígono inteiro, multiponto em pontos');
        afirmar.ok(aceita('poligono', 'MultiPolygon') && aceita('linha', 'MultiLineString') && !aceita('linha', 'MultiPolygon') && aceita('misto', 'MultiLineString'), 'camadas aceitam as formas múltiplas do seu tipo');

        // ponto dentro (escolha do vizinho em Unir)
        afirmar.ok(contemPonto(quadrado, ll([[10, 10]])[0]) && !contemPonto(quadrado, ll([[110, 10]])[0]), 'ponto dentro e fora');

        // histórico
        const h = criarHistorico([]);
        afirmar.ok(h.registrar([1]) && h.registrar([1, 2]) && !h.registrar([1, 2]), 'registra só mudanças');
        afirmar.igual(h.desfazer(), [1], 'desfazer');
        afirmar.igual(h.desfazer(), [], 'desfazer até o início');
        afirmar.igual(h.desfazer(), null, 'nada mais a desfazer');
        afirmar.igual(h.refazer(), [1], 'refazer');
        h.registrar([9]);
        afirmar.ok(!h.podeRefazer(), 'mudança nova apaga o que havia para refazer');
        afirmar.ok(h.registrar([9, 1], true), 'juntar substitui o último passo');
        afirmar.igual(h.desfazer(), [1], 'o passo juntado se desfaz de uma vez');
    }
};

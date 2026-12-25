/* Exportação (Node; KML e GPX no navegador, pelo OpenLayers): uma camada em GeoJSON e KML com atributos e medidas (multipolígono na camada de polígonos; lidos de volta
 * pelos leitores do app), a trilha como camada de linha e em GPX; regras das camadas (tipo, nome livre) e das colunas criadas na tabela. */
const { afirmar, modulo, libsGeopackage, leitorKml } = require('../lib');

module.exports = {
    nome: 'Exportação: camada em GeoJSON e KML (multi), com nome, observação, área e perímetro; trilha em GPX com trechos',
    async run(ctx) {
        const { ler: parseKml, paraKml, paraGpx, fechar } = await leitorKml(ctx);
        const { paraGeoJson, trechosTrilha } = await modulo('js/nucleo/exportar-regras.js');
        const { aceita, tipoDasFeicoes, nomeUnico, camadaDaTrilha, nomeColuna, valorColuna, sanearCampos, propriedadesDe, colunasDe, camadaDaLeitura } = await modulo('js/nucleo/camadas-regras.js');
        const { parseGeoJson } = await modulo('base/nucleo/vector/readers.js');
        const { deAlbers, paraAlbers } = await modulo('base/nucleo/geo/geometria.js');
        const [x0, y0] = paraAlbers([-7.1, -34.9]);
        const anel = [[0, 0], [200, 0], [200, 100], [0, 100], [0, 0]].map(([x, y]) => { const [lat, lon] = deAlbers([x0 + x, y0 + y]); return [lon, lat]; });
        const F = (geometry, nome = '', observacao = '') => ({ type: 'Feature', properties: { nome, observacao }, geometry });
        const lotes = { nome: 'Lotes', tipo: 'poligono', feicoes: [F({ type: 'Polygon', coordinates: [anel] }, 'João & Maria <Sítio>', 'Parte norte')] };
        const misto = { nome: 'Campo', tipo: 'misto', feicoes: [F({ type: 'Polygon', coordinates: [anel] }), F({ type: 'LineString', coordinates: [anel[0], anel[1]] }), F({ type: 'Point', coordinates: anel[2] })] };
        const t0 = Date.UTC(2026, 11, 4, 12);
        const trilha = [
            { lat: -7.1, lon: -34.9, alt: 10, precisao: 4, t: t0 }, { lat: -7.1001, lon: -34.9, alt: 11, precisao: 5, t: t0 + 5000 },
            { lat: -7.1002, lon: -34.9001, precisao: 5, t: t0 + 60000, inicio: true }, { lat: -7.1003, lon: -34.9001, precisao: 5, t: t0 + 65000 },
        ];

        // regras das camadas
        afirmar.ok(aceita('poligono', 'Polygon') && !aceita('poligono', 'Point') && aceita('misto', 'LineString'), 'tipo aceito pela camada');
        afirmar.igual(tipoDasFeicoes(misto.feicoes), 'misto', 'arquivo com tipos diferentes: misto');
        afirmar.igual(tipoDasFeicoes(lotes.feicoes), 'poligono', 'só polígonos');
        afirmar.igual(nomeUnico(' Lotes ', [{ nome: 'Lotes' }, { nome: 'Lotes (2)' }]), 'Lotes (3)', 'nome livre');
        afirmar.igual(nomeUnico('', []), 'Camada', 'nome vazio');

        // colunas da tabela de atributos: nome, valor, saneamento e exportação
        afirmar.igual(nomeColuna(' Área Útil ', { campos: [] }), 'area_util', 'nome de coluna sem acento, com "_"');
        for (const [texto, msg] of [['', 'Dê um nome'], ['1a', 'começando por letra'], ['nome', 'já existe'], ['area_util', 'já existe']]) {
            let erro = '';
            try { nomeColuna(texto, { campos: [{ nome: 'area_util', tipo: 'texto' }] }); } catch (e) { erro = e.message; }
            afirmar.ok(erro.includes(msg), `coluna "${texto}" recusada: ${erro}`);
        }
        afirmar.igual([valorColuna('numero', '1.234,5'), valorColuna('numero', '12.5'), valorColuna('numero', ' '), valorColuna('texto', ' a ')], [1234.5, 12.5, '', 'a'], 'valores das células');
        let erroNum = '';
        try { valorColuna('numero', 'abc'); } catch (e) { erroNum = e.message; }
        afirmar.ok(/não é um número/.test(erroNum), 'número inválido');
        afirmar.igual(sanearCampos([{ nome: 'ok', tipo: 'numero' }, { nome: 'ok', tipo: 'texto' }, { nome: 'Ruim', tipo: 'texto' }, { nome: 'area_ha', tipo: 'texto' }, { nome: 'x', tipo: 'data' }]), [{ nome: 'ok', tipo: 'numero' }], 'colunas saneadas');
        afirmar.igual(propriedadesDe({ properties: { mode: 'polygon', selected: true, alvo: true, nome: 'A', lote: 3 } }), { nome: 'A', observacao: '', lote: 3 }, 'propriedades sem as marcas do desenho');
        afirmar.igual(colunasDe({ campos: [{ nome: 'lote', tipo: 'numero' }] }).map(c => c.nome), ['nome', 'observacao', 'lote'], 'colunas da tabela');
        const comColuna = { ...lotes, campos: [{ nome: 'lote', tipo: 'numero' }, { nome: 'dono', tipo: 'texto' }], feicoes: [{ ...lotes.feicoes[0], properties: { ...lotes.feicoes[0].properties, lote: 7 } }] };
        const pc = JSON.parse(paraGeoJson(comColuna)).features[0].properties;
        afirmar.igual(Object.keys(pc), ['nome', 'observacao', 'lote', 'dono', 'area_ha', 'area_m2', 'perimetro_m'], 'GeoJSON com as colunas criadas');
        afirmar.igual([pc.lote, pc.dono], [7, ''], 'valores das colunas criadas');
        afirmar.ok((await paraKml(comColuna)).includes('<Data name="lote"><value>7</value></Data>'), 'KML com a coluna criada');

        const gj = JSON.parse(paraGeoJson(lotes));
        afirmar.igual(gj.name, 'Lotes', 'nome da camada no GeoJSON');
        afirmar.igual(gj.features[0].geometry.type, 'MultiPolygon', 'camada de polígonos sai como multipolígono');
        const p = gj.features[0].properties;
        afirmar.igual(Object.keys(p).slice(0, 2), ['nome', 'observacao'], 'atributos: nome e observação');
        afirmar.ok(!('proprietario' in p), 'sem proprietário');
        afirmar.igual(p.nome, 'João & Maria <Sítio>', 'nome');
        afirmar.perto(p.area_m2, 20000, 0.05, 'área em m²');
        afirmar.perto(p.area_ha, 2, 0.0001, 'área em ha');
        // perímetro geodésico (≈ 602 m: o retângulo é de 200 × 100 m em Albers, que longe do meridiano central não é conforme)
        const { perimetroM } = await modulo('base/nucleo/geo/geodesia.js');
        afirmar.perto(p.perimetro_m, perimetroM([anel.map(([lon, lat]) => [lat, lon])]), 0.006, 'perímetro');
        const gm = JSON.parse(paraGeoJson(misto));
        afirmar.igual(gm.features.map(f => f.geometry.type), ['Polygon', 'LineString', 'Point'], 'camada mista: geometrias simples');
        afirmar.perto(gm.features[1].properties.comprimento_m, 202.26, 0.01, 'comprimento da linha (200 m em Albers)');
        afirmar.igual(parseGeoJson(gj).length, 1, 'o GeoJSON é lido de volta');
        const gt = JSON.parse(paraGeoJson(camadaDaTrilha(trechosTrilha(trilha))));
        afirmar.igual(gt.features[0].geometry.type, 'MultiLineString', 'trilha com dois trechos');
        afirmar.igual(parseGeoJson(gt).length, 2, 'a trilha é lida de volta em 2 linhas');

        const kml = await paraKml(misto);
        const lidas = await parseKml(kml);
        afirmar.igual(lidas.map(f => f.kind), ['poly', 'line', 'point'], 'o KML é lido de volta');
        afirmar.ok(lidas[1].name === 'Linha 1' && lidas[2].name === 'Ponto 1' && lidas[0].name === 'Polígono 1', 'nome padrão: tipo e número');
        const kl = await paraKml(lotes);
        afirmar.igual((await parseKml(kl))[0].name, 'João & Maria <Sítio>', 'nome do polígono no KML (com escape)');
        afirmar.ok(kl.includes('<MultiGeometry><Polygon>') && kl.includes('<Data name="area_ha"><value>2</value></Data>'), 'multipolígono e área no ExtendedData');

        // carregar: as colunas do arquivo vão para a tabela; o Nome vem do nome da feição ou da 1ª coluna de texto
        const quadrado = [[[-34.9, -7.1], [-34.89, -7.1], [-34.89, -7.09], [-34.9, -7.09], [-34.9, -7.1]]];
        const ibge = { type: 'FeatureCollection', features: [
            { type: 'Feature', properties: { CD_MUN: 2302000, NM_MUN: 'Barro', SIGLA_UF: 'CE', 'Área total': 711.9, id: 7, Observação: 'ok', vazia: null }, geometry: { type: 'Polygon', coordinates: quadrado } },
            { type: 'Feature', properties: { CD_MUN: 2302109, NM_MUN: 'Barroquinha', SIGLA_UF: 'CE', 'Área total': '', id: 8 }, geometry: { type: 'Polygon', coordinates: quadrado } }] };
        let lida = camadaDaLeitura(parseGeoJson(ibge));
        afirmar.igual(lida.campos, [{ nome: 'cd_mun', tipo: 'numero' }, { nome: 'nm_mun', tipo: 'texto' }, { nome: 'sigla_uf', tipo: 'texto' },
            { nome: 'area_total', tipo: 'numero' }, { nome: 'id_2', tipo: 'numero' }, { nome: 'vazia', tipo: 'texto' }], 'colunas do arquivo (tipos; acento, espaço e "id" reservado)');
        afirmar.igual(lida.feicoes.map(f => f.properties), [
            { nome: 'Barro', observacao: 'ok', cd_mun: 2302000, nm_mun: 'Barro', sigla_uf: 'CE', area_total: 711.9, id_2: 7, vazia: '' },
            { nome: 'Barroquinha', observacao: '', cd_mun: 2302109, nm_mun: 'Barroquinha', sigla_uf: 'CE', area_total: '', id_2: 8, vazia: '' }], 'sem coluna nome: o Nome é a 1ª coluna de texto (NM_MUN)');
        afirmar.igual(sanearCampos(lida.campos), lida.campos, 'colunas válidas para a tabela');
        ibge.features.forEach((f, i) => { f.properties.Nome = 'Município ' + (i + 1); });
        lida = camadaDaLeitura(parseGeoJson(ibge));
        afirmar.ok(lida.feicoes[0].properties.nome === 'Município 1' && !lida.campos.some(c => /^nome/.test(c.nome)), 'com coluna Nome: o Nome vem dela, sem coluna repetida');
        lida = camadaDaLeitura(parseGeoJson({ type: 'Feature', properties: { codigo: 5, area: 2.5 }, geometry: { type: 'Point', coordinates: [-34.9, -7.1] } }));
        afirmar.ok(lida.feicoes[0].properties.nome === '' && lida.campos.length === 2, 'sem coluna de texto: Nome vazio');
        const kmlDados = '<kml><Document><Placemark><ExtendedData><SchemaData schemaUrl="#s"><SimpleData name="NM_MUN">Barro</SimpleData><SimpleData name="CD_MUN">2302000</SimpleData></SchemaData></ExtendedData>'
            + '<Point><coordinates>-34.9,-7.1</coordinates></Point></Placemark></Document></kml>';
        lida = camadaDaLeitura(await parseKml(kmlDados));
        afirmar.igual([lida.feicoes[0].properties.nome, lida.campos.map(c => c.nome)], ['Barro', ['nm_mun', 'cd_mun']], 'KML com SchemaData, sem <name>');
        // GeoPackage (fixtures/municipios.gpkg, gerado pelo ogr2ogr): as colunas da tabela, sem a geometria e o fid
        const { gpkgParaGeoJson } = await modulo('base/nucleo/vector/gpkg.js');
        const buf = require('fs').readFileSync(require('path').join(__dirname, '..', 'fixtures', 'municipios.gpkg'));
        lida = camadaDaLeitura(parseGeoJson(gpkgParaGeoJson(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), await libsGeopackage())));
        afirmar.igual([lida.campos, lida.feicoes.map(f => f.properties.nome)],
            [[{ nome: 'cd_mun', tipo: 'numero' }, { nome: 'nm_mun', tipo: 'texto' }, { nome: 'area_km2', tipo: 'numero' }], ['Barro', 'Barroquinha']], 'GPKG: colunas e Nome da 1ª coluna de texto');
        // o que o app exporta volta com as mesmas colunas (as medidas não viram colunas: são calculadas)
        const comColunas = { nome: 'Lotes', tipo: 'poligono', campos: [{ nome: 'dono', tipo: 'texto' }], feicoes: [{ type: 'Feature', properties: { nome: 'L1', observacao: 'obs', dono: 'Ana' }, geometry: { type: 'Polygon', coordinates: [anel] } }] };
        for (const [fmt, ler] of [['GeoJSON', (c) => parseGeoJson(paraGeoJson(c))], ['KML', async (c) => parseKml(await paraKml(c))]]) {
            lida = camadaDaLeitura(await ler(comColunas));
            afirmar.igual([lida.campos, lida.feicoes[0].properties], [[{ nome: 'dono', tipo: 'texto' }], { nome: 'L1', observacao: 'obs', dono: 'Ana' }], `${fmt} exportado e lido de volta`);
        }

        // colunas com nome de campo do KML (address, open, visibility) continuam colunas, na ordem da tabela
        const colunas = ['zona', 'visibility', 'open', 'address'], comReservados = { nome: 'P', tipo: 'ponto', campos: colunas.map(nome => ({ nome, tipo: 'texto' })),
            feicoes: [{ type: 'Feature', properties: { nome: 'P1', observacao: '', zona: 'Z & <1>', visibility: 'não', open: 'sim', address: 'Rua A' }, geometry: { type: 'Point', coordinates: [-34.9, -7.1] } }] };
        const kr = await paraKml(comReservados);
        afirmar.igual([...kr.matchAll(/<Data name="(\w+)"/g)].map(m => m[1]).filter(n => colunas.includes(n)), colunas, 'ordem das colunas no KML');
        afirmar.ok(!/<(visibility|open|address)>/.test(kr), 'colunas não viram campos do KML');
        afirmar.igual((await parseKml(kr))[0].attrs.zona, 'Z & <1>', 'valor com escape');

        const gpx = await paraGpx(trilha);
        const gpxZero = await paraGpx([{ lat: -7, lon: -35, alt: 12, t: t0 }, { lat: -7.1, lon: -35, alt: 0, t: t0 + 1000 }, { lat: -7.2, lon: -35, t: t0 + 2000 }]);
        afirmar.igual((gpxZero.match(/<ele>[^<]*/g) || []).join(), '<ele>12,<ele>0', 'altitude 0 gravada; a ausente não repete a anterior');
        await fechar();
        afirmar.igual((gpx.match(/<trkseg>/g) || []).length, 2, 'dois trechos no GPX');
        afirmar.igual((gpx.match(/<trkpt /g) || []).length, 4, 'quatro pontos');
        afirmar.ok(gpx.includes('<ele>10</ele>') && gpx.includes('<time>2026-12-04T12:00:00Z</time>'), 'altitude e hora');
        afirmar.ok(!/<trkpt lat="-7.1002" lon="-34.9001"><ele>/.test(gpx), 'ponto sem altitude não leva <ele>');
    }
};

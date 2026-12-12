/* FlatGeobuf (Node): a cola com a biblioteca flatgeobuf (vendor/flatgeobuf, ADR-0015; nucleo/flatgeobuf-ler.js) lê o
 * cabeçalho (tipo, colunas, total, limites), as feições de uma área pelo índice espacial (só as da área, com os atributos
 * nas colunas da tabela e o id = posição no arquivo), converte UTM SIRGAS 2000 para WGS 84 e pesquisa no arquivo inteiro
 * (sem acento, total e limite); recusa o arquivo sem índice espacial e o que não é FlatGeobuf.
 * Arquivos de teste (tests/fixtures), gerados pelo GDAL a partir de uma grade de 20 × 20 quadrados de 0,01° em Brasília
 * (cod_imovel DF-0001…DF-0400, municipio "São Sebastião" a cada 50, area_ha):
 *   ogr2ogr -f FlatGeobuf car.fgb grade.geojson -nln car_teste
 *   ogr2ogr -f FlatGeobuf car-utm.fgb grade.geojson -t_srs EPSG:31983
 *   ogr2ogr -f FlatGeobuf car-sem-indice.fgb grade.geojson -lco SPATIAL_INDEX=NO */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { afirmar, modulo, RAIZ } = require('../lib');

const FIX = path.join(__dirname, '..', 'fixtures');
const bytes = (nome) => new Uint8Array(fs.readFileSync(path.join(FIX, nome)));
const fluxo = (nome) => new Blob([bytes(nome)]).stream();
const recusa = async (p, re, msg) => { let e = null; try { await p; } catch (x) { e = x; } afirmar.ok(e && re.test(e.message), `${msg}: ${e ? e.message : 'não recusou'}`); };

module.exports = {
    nome: 'FlatGeobuf pela flatgeobuf: cabeçalho, feições de uma área pelo índice, UTM, pesquisa no arquivo inteiro; sem índice recusado',
    async run() {
        if (!globalThis.flatgeobuf) vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'vendor/flatgeobuf/flatgeobuf-geojson.min.js'), 'utf8'));
        const lib = globalThis.flatgeobuf;
        const { cabecalhoFgb, consultaDoCabecalho, lerArea, pesquisarArquivo } = await modulo('js/nucleo/flatgeobuf-ler.js');
        const { colunasDe } = await modulo('js/nucleo/camadas-regras.js');

        const { tipo, campos, consulta } = consultaDoCabecalho(await cabecalhoFgb(lib, fluxo('car.fgb')), 'c1');
        afirmar.igual([tipo, consulta.arquivo, consulta.total, consulta.def], ['poligono', 'c1', 400, null], 'tipo, arquivo, total, sem conversão (WGS 84)');
        afirmar.igual(campos, [{ nome: 'cod_imovel', tipo: 'texto' }, { nome: 'municipio', tipo: 'texto' }], 'colunas (area_ha, medida que o app calcula, fica de fora)');
        afirmar.perto(consulta.limites[0], -47.9, 1e-9, 'limite oeste');
        afirmar.perto(consulta.limites[3], -15.601, 1e-9, 'limite norte');

        // a área do canto sudoeste: 3 × 3 quadrados (o retângulo toca a borda dos vizinhos)
        const area = await lerArea(lib, bytes('car.fgb'), consulta, [-47.899, -15.799, -47.875, -15.775]);
        afirmar.igual(area.length, 9, 'só as feições da área (9 de 400)');
        const f = area.find(x => x.properties.cod_imovel === 'DF-0001');
        afirmar.ok(f && typeof f.id === 'number', 'id da feição (posição no arquivo)');
        afirmar.igual(f.properties, { nome: 'DF-0001', observacao: '', cod_imovel: 'DF-0001', municipio: 'Brasília' }, 'atributos nas colunas; Nome = a primeira coluna de texto');
        afirmar.perto(f.geometry.coordinates[0][0][0], -47.9, 1e-9, 'coordenada em WGS 84');

        // UTM 23S SIRGAS 2000 (EPSG:31983): convertido para longitude e latitude
        const utm = consultaDoCabecalho(await cabecalhoFgb(lib, fluxo('car-utm.fgb')), 'c2').consulta;
        afirmar.ok(utm.def && /utm/.test(utm.def), 'UTM: definição proj4 pelo código EPSG');
        afirmar.ok(utm.limites[0] <= -47.9 && utm.limites[0] > -47.91, `UTM: limite oeste em graus, o retângulo UTM convertido cobre a grade (${utm.limites[0]})`);
        const au = await lerArea(lib, bytes('car-utm.fgb'), utm, [-47.899, -15.799, -47.875, -15.775]);
        const fu = au.find(x => x.properties.cod_imovel === 'DF-0001');
        afirmar.ok(au.length >= 9 && au.length <= 16 && fu, `UTM: as feições da área (${au.length})`);
        afirmar.perto(fu.geometry.coordinates[0][0][0], -47.9, 1e-7, 'UTM: longitude convertida');
        afirmar.perto(fu.geometry.coordinates[0][0][1], -15.8, 1e-7, 'UTM: latitude convertida');

        // pesquisa no arquivo inteiro (sem acento; total além do limite)
        const cols = colunasDe({ campos });
        const r = await pesquisarArquivo(lib, fluxo('car.fgb'), consulta, cols, 'sao sebastiao', 50);
        afirmar.igual([r.total, r.achadas.length], [8, 8], 'pesquisa sem acento: as 8 de São Sebastião');
        afirmar.igual(r.achadas.map(a => a.feicao.properties.cod_imovel).sort(), ['DF-0050', 'DF-0100', 'DF-0150', 'DF-0200', 'DF-0250', 'DF-0300', 'DF-0350', 'DF-0400'], 'as feições achadas');
        afirmar.igual([r.achadas[0].coluna, r.achadas[0].feicao.geometry.type], ['municipio', 'Polygon'], 'coluna achada e geometria');
        const l = await pesquisarArquivo(lib, fluxo('car.fgb'), consulta, cols, 'DF-0', 5);
        afirmar.igual([l.total, l.achadas.length], [400, 5], 'limite: 5 achadas de 400');
        afirmar.igual((await pesquisarArquivo(lib, fluxo('car.fgb'), consulta, cols, 'DF-0399', 50)).achadas.map(a => a.feicao.properties.nome), ['DF-0399'], 'pesquisa pelo código');

        await recusa(cabecalhoFgb(lib, fluxo('car-sem-indice.fgb')).then(h => consultaDoCabecalho(h, 'c3')), /índice espacial/, 'sem índice espacial');
        await recusa(cabecalhoFgb(lib, fluxo('mapa.pmtiles')), /não é um FlatGeobuf/, 'arquivo que não é FlatGeobuf');
    },
};

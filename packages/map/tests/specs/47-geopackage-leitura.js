/* Leitura de GeoPackage (Node) com a sql.js e o WKB do OpenLayers (nucleo/vector/gpkg.js, ADR-0013): cada tipo de geometria,
 * altitude e medida descartadas, furo, view espacial, coluna acrescentada depois com valor padrão, feição sem geometria
 * (fica de fora), curva e arquivo que não é GeoPackage (recusados com o motivo). fixtures/geopackage-*.gpkg. */
const fs = require('fs'), path = require('path');
const { afirmar, modulo, libsGeopackage } = require('../lib');

module.exports = {
    nome: 'GeoPackage: tipos de geometria, view, valor padrão de coluna; curva e arquivo inválido recusados com o motivo',
    async run() {
        const { gpkgParaGeoJson } = await modulo('base/nucleo/vector/gpkg.js');
        const libs = await libsGeopackage();
        const bytes = (nome) => { const b = fs.readFileSync(path.join(__dirname, '..', 'fixtures', nome)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
        const { features } = gpkgParaGeoJson(bytes('geopackage-casos.gpkg'), libs);
        const formas = features.filter(f => f.properties.layer === 'formas'), geom = (n) => (formas.find(f => f.properties.nome === n) || {}).geometry;

        const quadrado = (x, y, l) => [[x, y], [x + l, y], [x + l, y + l], [x, y + l], [x, y]], furado = [quadrado(-45, -15, 0.5), quadrado(-44.9, -14.9, 0.1)];
        const esperado = {
            'ponto': { type: 'Point', coordinates: [-45, -15] },
            'linha com altitude': { type: 'LineString', coordinates: [[-45, -15], [-44.5, -14.5]] },
            'com furo': { type: 'Polygon', coordinates: furado },
            'multipoligono': { type: 'MultiPolygon', coordinates: [furado, [quadrado(-43, -15, 0.5)]] },
            'multiponto': { type: 'MultiPoint', coordinates: [[-45, -15], [-44, -14]] },
            'colecao': { type: 'GeometryCollection', geometries: [{ type: 'Point', coordinates: [-45, -15] }, { type: 'LineString', coordinates: [[-45, -15], [-44, -14]] }] },
            'ponto ZM': { type: 'Point', coordinates: [-45, -15] },
        };
        // o SIRGAS 2000 passa pelo proj4: compara com 9 casas (0,1 mm)
        const arred = (g) => JSON.parse(JSON.stringify(g), (k, v) => typeof v === 'number' ? +v.toFixed(9) : v);
        for (const [n, g] of Object.entries(esperado)) afirmar.igual(arred(geom(n)), arred(g), n);
        afirmar.igual(formas.length, Object.keys(esperado).length, 'as feições sem geometria e de geometria vazia ficam de fora');
        afirmar.igual(formas[0].properties, { nome: 'ponto', situacao: 'ativa', name: 'ponto', layer: 'formas' }, 'atributos: sem a chave, com o valor padrão da coluna nova');

        const view = features.filter(f => f.properties.layer === 'so pontos');
        afirmar.igual(view.map(f => [f.properties, arred(f.geometry)]), [[{ nome: 'ponto', name: 'ponto', layer: 'so pontos' }, esperado.ponto]], 'view espacial lida como camada');

        const erro = (buf) => { try { gpkgParaGeoJson(buf, libs); return ''; } catch (e) { return e.message; } };
        afirmar.ok(/não suportado no GeoPackage \(8\)/.test(erro(bytes('geopackage-curva.gpkg'))), 'curva recusada com o motivo');
        afirmar.ok(/não é um GeoPackage \(SQLite\) válido/.test(erro(new TextEncoder().encode('nada disso').buffer)), 'arquivo que não é SQLite');
        const truncado = new Uint8Array(2000).fill(255); truncado.set(new Uint8Array(bytes('geopackage-curva.gpkg')).subarray(0, 100));
        afirmar.ok(/não é um GeoPackage \(SQLite\) válido/.test(erro(truncado.buffer)), 'SQLite corrompido: ' + erro(truncado.buffer));
    }
};

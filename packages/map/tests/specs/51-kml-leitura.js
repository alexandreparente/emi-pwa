/* Leitura de KML pelo OpenLayers (nucleo/vector/readers.js): só o ExtendedData vira atributo (não a descrição nem a visibilidade),
 * também com displayName; nome pelo <name> ou pelo dado nome; as partes de um MultiGeometry ficam na mesma feição; furo; trilha
 * (gx:Track) como linha; KML 2.3 lido como 2.2; a camada é o nome do arquivo, e não a pasta; sem geometria ou malformado, erro. */
const { afirmar, leitorKml } = require('../lib');

const kml = (corpo) => `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2"><Document><Folder><name>Pasta</name>${corpo}</Folder></Document></kml>`;
const anel = (x, d) => `<LinearRing><coordinates>${x},-7,0 ${x + d},-7,0 ${x + d},${-7 - d},0 ${x},-7,0</coordinates></LinearRing>`;
const poligono = (x, furo = '') => `<Polygon><outerBoundaryIs>${anel(x, 1)}</outerBoundaryIs>${furo}</Polygon>`;

module.exports = {
    nome: 'KML pelo leitor do OpenLayers: nome, atributos, MultiGeometry, furo, trilha, erros',
    async run(ctx) {
        const { ler, fechar } = await leitorKml(ctx);
        const [a, b, c, d, t] = await ler(kml(
            `<Placemark><name> Lote 1 </name><description>texto</description><visibility>1</visibility><ExtendedData><Data name="dono"><displayName>Dono</displayName><value>Ana</value></Data><Data name="obs"><value></value></Data></ExtendedData>${poligono(-36, `<innerBoundaryIs>${anel(-35.8, 0.1)}</innerBoundaryIs>`)}</Placemark>`
            + '<Placemark><ExtendedData><SchemaData schemaUrl="#s"><SimpleData name="Nome">Ponto X</SimpleData><SimpleData name="lote">7</SimpleData></SchemaData></ExtendedData><Point><coordinates>-35.5,-7.25</coordinates></Point></Placemark>'
            + `<Placemark><name>M</name><MultiGeometry>${poligono(-36)}${poligono(-34)}</MultiGeometry></Placemark>`
            + '<Placemark><name>T</name><gx:Track><when>2026-01-01T00:00:00Z</when><when>2026-01-01T00:01:00Z</when><gx:coord>-35 -7 0</gx:coord><gx:coord>-35.1 -7.1 0</gx:coord></gx:Track></Placemark>'));
        afirmar.igual([a.name, a.attrs, a.rings.length, a.rings[0], a.layer], ['Lote 1', { dono: 'Ana', obs: '' }, 2, [[-7, -36], [-7, -35], [-8, -35]], 'KML'], 'polígono com furo e atributos');
        afirmar.igual(b, { kind: 'point', name: 'Ponto X', layer: 'KML', attrs: { lote: '7' }, c: [-7.25, -35.5] }, 'sem <name>: o dado Nome');
        afirmar.igual([c.kind, c.name, d.kind, d.name], ['poly', 'M', 'poly', 'M'], 'as duas partes do MultiGeometry');
        afirmar.igual([t.kind, t.coords], ['line', [[-7, -35], [-7.1, -35.1]]], 'gx:Track como linha');
        // KML 2.3: lido como 2.2; o que é só do 2.3 (Track fora do gx) fica de fora, sem impedir o resto
        const novo = kml(`<Placemark><name>L</name><ExtendedData><Data name="dono"><value>Ana</value></Data></ExtendedData>${poligono(-36)}</Placemark><Placemark><Track><when>2026-01-01T00:00:00Z</when><coord>-35 -7 0</coord></Track></Placemark>`).replace('opengis.net/kml/2.2', 'opengis.net/kml/2.3');
        const v23 = await ler(novo), prefixo = await ler('<k:kml xmlns:k="http://www.opengis.net/kml/2.3"><k:Placemark><k:Point><k:coordinates>-35,-7</k:coordinates></k:Point></k:Placemark></k:kml>');
        afirmar.igual([v23.map(f => [f.kind, f.name, f.attrs]), prefixo[0].c], [[['poly', 'L', { dono: 'Ana' }]], [-7, -35]], 'KML 2.3');
        const erro = (texto) => ler(texto).then(() => '', e => e.message);
        afirmar.ok(/não tem pontos/.test(await erro(kml(''))) && /inválido/.test(await erro('<kml><a></kml>')), 'sem geometria ou malformado: erro');
        await fechar();
    },
};

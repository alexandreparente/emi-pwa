/* Camadas de sobreposição: KML (com estilo próprio, que não vale: as cores são as do tema), KMZ e GeoJSON (também em UTM, com crs) pelo
 * leitor compartilhado; nome da camada pelo arquivo, com uma camada por tipo de feição; o que as definições guardam (nome, texto e tipo) volta igual; arquivo sem geometria,
 * recusado com aviso; o desenho no mapa, com a cor do tema. */
const { afirmar, abrir, montarZip } = require('../lib');

const ANEL = [[-35, -7], [-34.9, -7], [-34.9, -7.1], [-35, -7]];
const KML = '<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Documento</name><Style id="s"><PolyStyle><color>ff00ff00</color></PolyStyle></Style><Folder>'
    + `<Placemark><name>Lote</name><styleUrl>#s</styleUrl><Polygon><outerBoundaryIs><LinearRing><coordinates>${ANEL.map(c => c.join()).join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`
    + '<Placemark><name>P1</name><Point><coordinates>-34.95,-7.05</coordinates></Point></Placemark></Folder></Document></kml>';
const UTM = { type: 'FeatureCollection', crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::31985' } }, features: [{ type: 'Feature', properties: { nome: 'L' }, geometry: { type: 'LineString', coordinates: [[290000, 9220000], [291000, 9221000]] } }] };

module.exports = {
    nome: 'Camadas de sobreposição: KML, KMZ, GeoJSON e GPKG pelo leitor compartilhado, cores do tema, definições, arquivo recusado',
    async run(ctx) {
        const { page, erros } = await abrir(ctx);
        // ladrilho branco: sem mapa base, o app não desenha as camadas
        await page.route(u => u.hostname !== '127.0.0.1', r => r.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#fff"/></svg>' }));
        const enviar = async (nome, buffer) => { await page.setInputFiles('#kml-upload', { name: nome, mimeType: 'application/octet-stream', buffer }); await page.waitForTimeout(400); };
        const camadas = () => page.evaluate(async () => (await import('./js/mapas/kml.js')).kmlLayers.map(l => ({ file: l.file, nome: l.data.name, tipos: l.data.features.map(f => f.kind + ':' + f.name), bounds: l.data.bounds })));
        await enviar('area.kml', Buffer.from(KML));
        await enviar('area.kmz', montarZip([{ nome: 'doc.kml', dados: KML, deflate: true }]));
        await enviar('trecho.geojson', Buffer.from(JSON.stringify(UTM)));
        await enviar('vazio.kml', Buffer.from('<kml></kml>'));
        const c = await camadas();
        afirmar.igual(c.map(x => [x.nome, x.tipos]), [['trecho', ['line:L']], ['area (pontos)', ['point:P1']], ['area (polígonos)', ['poly:Lote']], ['area (pontos)', ['point:P1']], ['area (polígonos)', ['poly:Lote']]], 'camadas lidas, uma por tipo de feição, a última carregada em cima; a vazia, não');
        afirmar.igual(c[4].bounds, [[-7.1, -35], [-7, -34.9]], 'extensão');
        afirmar.ok(Math.abs(c[0].bounds[0][0] + 7.05) < 0.1 && Math.abs(c[0].bounds[0][1] + 34.9) < 0.1, 'GeoJSON em UTM convertido: ' + JSON.stringify(c[0].bounds));
        afirmar.ok(/vazio\.kml/.test(await page.evaluate(() => document.getElementById('toast').innerText)), 'aviso do arquivo sem geometria');
        afirmar.igual(await page.textContent('#kml-count-label'), 'Camadas (5)', 'lista');

        // GeoPackage de um ponto, feito aqui com o mesmo sql.js
        const gpkg = await page.evaluate(async () => {
            const { SQL } = await (await import('./base/plataforma/catalogos/geopackage.js')).carregarGeopackage();
            const db = new SQL.Database(), wkb = new Uint8Array(21), v = new DataView(wkb.buffer);
            v.setUint8(0, 1); v.setUint32(1, 1, true); v.setFloat64(5, -34.95, true); v.setFloat64(13, -7.05, true);
            const g = new Uint8Array([0x47, 0x50, 0, 1, 0xe6, 0x10, 0, 0, ...wkb]);
            db.run(`CREATE TABLE gpkg_contents (table_name TEXT, data_type TEXT, identifier TEXT, srs_id INTEGER);
                CREATE TABLE gpkg_geometry_columns (table_name TEXT, column_name TEXT, geometry_type_name TEXT, srs_id INTEGER, z INTEGER, m INTEGER);
                CREATE TABLE gpkg_spatial_ref_sys (srs_name TEXT, srs_id INTEGER, organization TEXT, organization_coordsys_id INTEGER, definition TEXT);
                INSERT INTO gpkg_spatial_ref_sys VALUES ('WGS 84', 4326, 'EPSG', 4326, '');
                INSERT INTO gpkg_contents VALUES ('pontos', 'features', 'pontos', 4326); INSERT INTO gpkg_geometry_columns VALUES ('pontos', 'geom', 'POINT', 4326, 0, 0);
                CREATE TABLE pontos (fid INTEGER PRIMARY KEY, geom BLOB, nome TEXT)`);
            db.run('INSERT INTO pontos VALUES (1, ?, ?)', [g, 'G1']);
            return [...db.export()];
        });
        await enviar('campo.gpkg', Buffer.from(gpkg));
        await page.waitForFunction(() => document.getElementById('kml-count-label').textContent === 'Camadas (6)');
        const d = (await camadas())[0];
        afirmar.igual([d.nome, d.tipos, d.bounds[0]], ['campo', ['point:G1'], [-7.05, -34.95]], 'GeoPackage');

        // as definições guardam nome e texto: a camada volta igual
        afirmar.ok(await page.evaluate(async () => {
            const { relerCamada, kmlLayers } = await import('./js/mapas/kml.js');
            return kmlLayers.every(l => JSON.stringify(relerCamada({ file: l.file, text: l.text, tipo: l.tipo }).data.features) === JSON.stringify(l.data.features));
        }), 'relidas do texto guardado, iguais');
        // o desenho: a cor do tema (vermelho aqui), e não o verde do arquivo
        const cores = await page.evaluate(async () => {
            const { overviewCanvas } = await import('./js/mapas/draw.js');
            const r = await overviewCanvas({ points: [], W: 400, H: 400, colors: { marker: { fill: '#ff0000', stroke: '#ffffff' }, overlay: { line: '#ff0000', fill: 'rgba(255, 0, 0, 0.25)' } } }, { lat: -7.05, lon: -34.95, z: 11 });
            const cv = r.canvas || r, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
            let vermelhos = 0, verdes = 0;
            for (let i = 0; i < d.length; i += 4) { if (d[i] > 200 && d[i + 1] < 60 && d[i + 3] > 200) vermelhos++; if (d[i + 1] > 200 && d[i] < 60) verdes++; }
            return { vermelhos, verdes };
        });
        afirmar.ok(cores.vermelhos > 200 && cores.verdes === 0, 'nas cores do tema: ' + JSON.stringify(cores));
        afirmar.semErros(erros);
        await page.close();
    },
};

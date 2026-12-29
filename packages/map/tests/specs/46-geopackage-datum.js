/* GeoPackage em datum antigo (Node): SAD69(96) e Córrego Alegre 1970-72 vão ao WGS 84 com os parâmetros da EPSG
 * (nucleo/raster/crs.js), pelo código da organização, mesmo com srs_id próprio do arquivo; um datum sem transformação
 * conhecida (Córrego Alegre 1961) é recusado com o motivo, em vez de sair fora do lugar.
 * Arquivos de fixtures/ com a WKT que o GDAL grava (sem TOWGS84), um ponto por camada em -45,5; -15,25 no datum da camada.
 * Valores esperados: PROJ 9.8.1, operações "SAD69(96) to SIRGAS 2000 (2)" e "Corrego Alegre 1970-72 to SIRGAS 2000 (2)";
 * no SAD69, os 3 parâmetros do IBGE que o app já usava. */
const fs = require('fs'), path = require('path');
const { afirmar, modulo, libsGeopackage } = require('../lib');

const ESPERADO = {
    sad69_96_geo: [-45.500421859895816, -15.25044931968162], sad69_96_utm: [-45.500421859895816, -15.25044931968162],
    sad69_96_poli: [-45.500421859895816, -15.25044931968162], srs_proprio: [-45.500421859895816, -15.25044931968162],
    corrego_geo: [-45.50027010893039, -15.250244051525094], corrego_utm: [-45.50027010893039, -15.250244051525094],
    sad69_utm: [-45.50041547579661, -15.250451966485722],
};

module.exports = {
    nome: 'GeoPackage em datum antigo: SAD69(96) e Córrego Alegre no lugar certo; sem transformação conhecida, recusado',
    async run() {
        const { gpkgParaGeoJson } = await modulo('base/nucleo/vector/gpkg.js');
        const libs = await libsGeopackage();
        const ler = (nome) => { const b = fs.readFileSync(path.join(__dirname, '..', 'fixtures', nome)); return gpkgParaGeoJson(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), libs); };
        const { features } = await ler('datum-antigo.gpkg');
        afirmar.igual(features.map(f => f.properties.layer).sort(), Object.keys(ESPERADO).sort(), 'camadas do arquivo');
        for (const f of features) {
            const [lon, lat] = f.geometry.coordinates, [lonE, latE] = ESPERADO[f.properties.layer];
            const m = Math.hypot((lat - latE) * 111320, (lon - lonE) * 111320 * Math.cos(latE * Math.PI / 180));
            afirmar.ok(m < 0.01, `${f.properties.layer}: ${m.toFixed(3)} m do valor do PROJ`);
        }
        let msg = '';
        try { await ler('datum-sem-transformacao.gpkg'); } catch (e) { msg = e.message; }
        afirmar.ok(/Corrego Alegre 1961/.test(msg) && /sem transformação conhecida/.test(msg), 'Córrego Alegre 1961 recusado com o motivo: ' + msg);
    }
};

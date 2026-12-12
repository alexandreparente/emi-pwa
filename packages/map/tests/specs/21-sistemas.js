/* Sistemas de coordenadas na leitura (Node, proj4): GeoJSON antigo com crs (SIRGAS 2000 / UTM, SAD69, CRS84) convertido
 * para longitude e latitude WGS 84; sistema desconhecido recusado com o motivo; SIRGAS 2000 e SAD69 com o próprio datum
 * (nucleo/raster/crs.js), não como WGS 84; o GeoPackage passa sempre pelo proj4. */
const { afirmar, modulo } = require('../lib');

module.exports = {
    nome: 'Sistemas de coordenadas: GeoJSON com crs (UTM SIRGAS 2000, SAD69, CRS84), desconhecido recusado, datum de cada sistema',
    async run() {
        const { parseGeoJson } = await modulo('base/nucleo/vector/readers.js');
        const { DEF_GEO, DEF_SIRGAS, DEF_SAD69, defEpsg, epsgDoGeoJson } = await modulo('base/nucleo/raster/crs.js');
        const proj4 = globalThis.proj4;
        afirmar.ok(typeof proj4 === 'function', 'proj4 carregado');
        const ponto = (crs, coordinates) => parseGeoJson({ type: 'FeatureCollection', crs, features: [{ type: 'Feature', properties: { name: 'P' }, geometry: { type: 'Point', coordinates } }] })[0].c;

        // SIRGAS 2000 / UTM 23S: as coordenadas em metros voltam a [lat, lon]
        const [e, n] = proj4(DEF_GEO, defEpsg(31983)).forward([-47.9, -15.8]);
        afirmar.ok(e > 100000 && e < 900000 && n > 8000000, `UTM 23S em metros: ${e}, ${n}`);
        for (const nome of ['EPSG:31983', 'urn:ogc:def:crs:EPSG::31983', 'urn:ogc:def:crs:EPSG:6.6:31983']) {
            const [lat, lon] = ponto({ type: 'name', properties: { name: nome } }, [e, n]);
            afirmar.ok(Math.abs(lat + 15.8) < 1e-7 && Math.abs(lon + 47.9) < 1e-7, `${nome} convertido: ${lat}, ${lon}`);
        }
        afirmar.igual(epsgDoGeoJson({ type: 'EPSG', properties: { code: 4674 } }), 4674, 'crs do tipo EPSG');
        // CRS84 e sem crs: longitude e latitude WGS 84
        afirmar.igual(ponto({ type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } }, [-47.9, -15.8]), [-15.8, -47.9], 'CRS84');
        afirmar.igual(ponto(undefined, [-47.9, -15.8]), [-15.8, -47.9], 'sem crs (RFC 7946)');
        // desconhecido: recusa com o motivo
        let msg = '';
        try { ponto({ type: 'name', properties: { name: 'EPSG:2193' } }, [1, 2]); } catch (err) { msg = err.message; }
        afirmar.ok(/não reconhecido \(EPSG:2193\)/.test(msg), 'EPSG desconhecido recusado: ' + msg);

        // datum de cada sistema: SAD69 → WGS 84 desloca dezenas de metros (3 parâmetros do IBGE); SIRGAS 2000 é a
        // transformação nula da EPSG (diferença < 1 mm)
        afirmar.ok(DEF_SIRGAS !== DEF_GEO && /GRS80/.test(DEF_SIRGAS) && defEpsg(4674) === DEF_SIRGAS && defEpsg(4618) === DEF_SAD69, 'SIRGAS 2000 e SAD69 com definição própria');
        const [lat, lon] = ponto({ type: 'name', properties: { name: 'EPSG:4618' } }, [-47.9, -15.8]);
        const dm = Math.hypot((lat + 15.8) * 111320, (lon + 47.9) * 111320 * Math.cos(15.8 * Math.PI / 180));
        afirmar.ok(dm > 30 && dm < 100, `SAD69 deslocado ${dm.toFixed(1)} m`);
        const [ls, os] = ponto({ type: 'name', properties: { name: 'EPSG:4674' } }, [-47.9, -15.8]);
        afirmar.ok(Math.abs(ls + 15.8) * 111320 < 0.001 && Math.abs(os + 47.9) * 111320 < 0.001, 'SIRGAS 2000 pelo proj4, diferença < 1 mm');
        afirmar.ok(/sirgas|GRS80/i.test(defEpsg(31983)) && !/datum=WGS84/.test(defEpsg(31983)), 'UTM SIRGAS 2000 no GRS80, não no WGS 84');
    }
};

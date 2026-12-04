/**
 * Definições proj4 para o CRS de um GeoTIFF/item STAC. Puro (sem DOM, sem proj4).
 * O Albers do Brazil Data Cube é o do IBGE: paralelos −2°/−22°, origem −12°/−54°, FE 5 000 000, FN 10 000 000.
 */
export const DEF_ALBERS_BDC = '+proj=aea +lat_0=-12 +lon_0=-54 +lat_1=-2 +lat_2=-22 +x_0=5000000 +y_0=10000000 +ellps=GRS80 +units=m +no_defs';
export const DEF_GEO = '+proj=longlat +datum=WGS84 +no_defs';
/** Web Mercator (EPSG:3857): o dos mapas na web (blocos XYZ, Leaflet) */
export const DEF_MERCATOR = '+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +no_defs';

/** UTM sul/norte com datum WGS84 (a diferença para SIRGAS 2000 é < 1 m) */
export const defUtm = (zona, sul) => `+proj=utm +zone=${zona}${sul ? ' +south' : ''} +datum=WGS84 +units=m +no_defs`;

/** @returns {string|null} definição proj4 para um código EPSG conhecido */
export function defEpsg(epsg) {
    const e = Number(epsg);
    if (!e) return null;
    if (e === 4326 || e === 4674 || e === 4618) return DEF_GEO;
    if (e >= 32601 && e <= 32660) return defUtm(e - 32600, false);
    if (e >= 32701 && e <= 32760) return defUtm(e - 32700, true);
    if (e >= 31978 && e <= 31985) return defUtm(e - 31978 + 18, true);   // SIRGAS 2000 / UTM 18S–25S
    if (e === 10857) return DEF_ALBERS_BDC;
    if (e === 3857 || e === 900913 || e === 102100) return DEF_MERCATOR;
    if (e >= 31965 && e <= 31976) return defUtm(e - 31965 + 11, false);   // SIRGAS 2000 / UTM 11N–22N
    return null;
}

/**
 * Escolhe a definição do CRS da imagem: EPSG do item, depois chaves GeoTIFF (EPSG ou Albers definido
 * pelo usuário), por fim o Albers do BDC quando a imagem for do próprio BDC e nada identifica o CRS.
 * @param {{epsg?:number|null, codigo?:string|null}} item
 * @param {object} geoKeys resultado de image.getGeoKeys()
 */
export function defDaImagem(item = {}, geoKeys = {}) {
    const doCodigo = item.codigo && /^EPSG:(\d+)$/i.exec(item.codigo);
    const d1 = defEpsg(item.epsg) || (doCodigo && defEpsg(doCodigo[1]));
    if (d1) return d1;
    const pcs = geoKeys.ProjectedCSTypeGeoKey, gcs = geoKeys.GeographicTypeGeoKey;
    if (pcs && pcs !== 32767) { const d = defEpsg(pcs); if (d) return d; }
    if (geoKeys.ProjCoordTransGeoKey === 11) {   // CT_AlbersEqualArea definido nas chaves
        const g = (k) => geoKeys[k];
        const lon0 = g('ProjNatOriginLongGeoKey') ?? g('ProjCenterLongGeoKey'), lat0 = g('ProjNatOriginLatGeoKey') ?? g('ProjCenterLatGeoKey');
        if ([lon0, lat0, g('ProjStdParallel1GeoKey'), g('ProjStdParallel2GeoKey')].every(v => v != null))
            return `+proj=aea +lat_0=${lat0} +lon_0=${lon0} +lat_1=${g('ProjStdParallel1GeoKey')} +lat_2=${g('ProjStdParallel2GeoKey')} +x_0=${g('ProjFalseEastingGeoKey') || 0} +y_0=${g('ProjFalseNorthingGeoKey') || 0} +ellps=GRS80 +units=m +no_defs`;
    }
    if (gcs && gcs !== 32767 && (!pcs || pcs === 32767) && !geoKeys.ProjCoordTransGeoKey) return DEF_GEO;
    throw new Error('Sistema de coordenadas da imagem não reconhecido (EPSG ' + (item.epsg || pcs || gcs || '?') + ')');
}

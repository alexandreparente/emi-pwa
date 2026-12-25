/**
 * Definições proj4 dos sistemas de coordenadas que os apps conhecem pelo código EPSG (GeoTIFF/item STAC, GeoPackage,
 * GeoJSON com crs, GeoPDF, Medições). Puro (sem DOM, sem proj4). Cada sistema com o próprio datum: o SIRGAS 2000 no
 * elipsoide GRS80, com a transformação para o WGS 84 da EPSG (SIRGAS 2000 to WGS 84 (1), nula: +towgs84=0); o SAD69 com os
 * 3 parâmetros do IBGE (EPSG:4618); o SAD69(96) e o Córrego Alegre 1970-72 com os 3 parâmetros da EPSG para o SIRGAS 2000
 * (SAD69(96) to SIRGAS 2000 (2) e Corrego Alegre 1970-72 to SIRGAS 2000 (2); exatidão de 5 m), conferidos na base do PROJ
 * 9.8.1. O Córrego Alegre 1961 (EPSG:5524) não tem transformação na EPSG e fica de fora. As coordenadas guardadas são latitude e longitude WGS 84 (DEF_GEO); toda conversão é
 * do proj4, inclusive a dos sistemas geográficos.
 * O Albers do Brazil Data Cube é o do IBGE (SIRGAS 2000 / Brasil Albers, EPSG:10857): paralelos −2°/−22°, origem −12°/−54°,
 * FE 5 000 000, FN 10 000 000.
 */
const SIRGAS = '+ellps=GRS80 +towgs84=0,0,0,0,0,0,0';
const SAD69 = '+ellps=aust_SA +towgs84=-66.87,4.37,-38.52,0,0,0,0';
const SAD69_96 = '+ellps=aust_SA +towgs84=-67.35,3.88,-38.22,0,0,0,0';
const CORREGO = '+ellps=intl +towgs84=-206.05,168.28,-3.82,0,0,0,0';
export const DEF_ALBERS_BDC = `+proj=aea +lat_0=-12 +lon_0=-54 +lat_1=-2 +lat_2=-22 +x_0=5000000 +y_0=10000000 ${SIRGAS} +units=m +no_defs`;
/** WGS 84 (EPSG:4326): o das coordenadas guardadas */
export const DEF_GEO = '+proj=longlat +datum=WGS84 +no_defs';
/** SIRGAS 2000 (Geográfico), EPSG:4674 */
export const DEF_SIRGAS = `+proj=longlat ${SIRGAS} +no_defs`;
/** SAD69 (Geográfico), EPSG:4618 */
export const DEF_SAD69 = `+proj=longlat ${SAD69} +no_defs`;
/** SAD69(96) (Geográfico), EPSG:5527 */
export const DEF_SAD69_96 = `+proj=longlat ${SAD69_96} +no_defs`;
/** Córrego Alegre 1970-72 (Geográfico), EPSG:4225 */
export const DEF_CORREGO = `+proj=longlat ${CORREGO} +no_defs`;
/** Policônica do Brasil, no datum dado */
const policonica = (datum) => `+proj=poly +lat_0=0 +lon_0=-54 +x_0=5000000 +y_0=10000000 ${datum} +units=m +no_defs`;
/** Web Mercator (EPSG:3857): o dos mapas na web (blocos XYZ, Leaflet) */
export const DEF_MERCATOR = '+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +no_defs';

/** UTM sul/norte: datum 'wgs84' (padrão), 'sirgas2000', 'sad69', 'sad69-96' ou 'corrego' */
export const defUtm = (zona, sul, datum = 'wgs84') => `+proj=utm +zone=${zona}${sul ? ' +south' : ''} ${{ wgs84: '+datum=WGS84', sirgas2000: SIRGAS, sad69: SAD69, 'sad69-96': SAD69_96, corrego: CORREGO }[datum]} +units=m +no_defs`;

/** @returns {string|null} definição proj4 para um código EPSG conhecido */
export function defEpsg(epsg) {
    const e = Number(epsg);
    if (!e) return null;
    if (e === 4326 || e === 4979) return DEF_GEO;                         // WGS 84 (2D e 3D)
    if (e === 4674) return DEF_SIRGAS;
    if (e === 4618 || e === 4291) return DEF_SAD69;                       // SAD69 (4291: o código antigo)
    if (e === 4269) return '+proj=longlat +datum=NAD83 +no_defs';
    if (e >= 32601 && e <= 32660) return defUtm(e - 32600, false);
    if (e >= 32701 && e <= 32760) return defUtm(e - 32700, true);
    if (e >= 31978 && e <= 31985) return defUtm(e - 31978 + 18, true, 'sirgas2000');   // SIRGAS 2000 / UTM 18S–25S
    if (e >= 31965 && e <= 31976) return defUtm(e - 31965 + 11, false, 'sirgas2000');  // SIRGAS 2000 / UTM 11N–22N
    if (e >= 29187 && e <= 29195) return defUtm(e - 29170, true, 'sad69');             // SAD69 / UTM 17S–25S
    if (e >= 29168 && e <= 29172) return defUtm(e - 29150, false, 'sad69');            // SAD69 / UTM 18N–22N
    if (e >= 29177 && e <= 29185) return defUtm(e - 29160, true, 'sad69');             // códigos antigos (na EPSG, no elipsoide GRS 1967: até 12 cm de diferença)
    if (e >= 29118 && e <= 29122) return defUtm(e - 29100, false, 'sad69');
    if (e === 5463) return defUtm(17, false, 'sad69');
    if (e === 29101 || e === 29100) return policonica(SAD69);
    if (e === 5527) return DEF_SAD69_96;
    if (e >= 5531 && e <= 5535) return defUtm(e - 5510, true, 'sad69-96');             // SAD69(96) / UTM 21S–25S
    if (e === 5858) return defUtm(22, true, 'sad69-96');
    if (e >= 5875 && e <= 5877) return defUtm(e - 5857, true, 'sad69-96');             // SAD69(96) / UTM 18S–20S
    if (e === 5530) return policonica(SAD69_96);
    if (e === 4225) return DEF_CORREGO;
    if (e >= 22521 && e <= 22525) return defUtm(e - 22500, true, 'corrego');           // Córrego Alegre 1970-72 / UTM 21S–25S
    if (e === 10857) return DEF_ALBERS_BDC;
    if (e === 3857 || e === 900913 || e === 102100) return DEF_MERCATOR;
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
    if (gcs && gcs !== 32767 && (!pcs || pcs === 32767) && !geoKeys.ProjCoordTransGeoKey) { const d = defEpsg(gcs); if (d) return d; }
    throw new Error('Sistema de coordenadas da imagem não reconhecido (EPSG ' + (item.epsg || pcs || gcs || '?') + ')');
}

/** Código EPSG do membro crs de um GeoJSON antigo (2008): { type: 'name', properties: { name: 'EPSG:31983' |
 *  'urn:ogc:def:crs:EPSG::31983' } } ou { type: 'EPSG', properties: { code } }; CRS84 (longitude e latitude WGS 84) é o
 *  4326; sem crs, null */
export function epsgDoGeoJson(crs) {
    if (!crs || typeof crs !== 'object') return null;
    const p = crs.properties || {};
    if (crs.type === 'EPSG' && p.code) return Number(p.code);
    const nome = String(p.name || '');
    if (/CRS:?84$/i.test(nome)) return 4326;
    const m = /EPSG:(?:[\d.]*:)?(\d+)$/i.exec(nome);
    if (m) return Number(m[1]);
    throw new Error(`Sistema de coordenadas do GeoJSON não reconhecido (${nome || crs.type}).`);
}

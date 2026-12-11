import { zipEntries, zipRead } from '../util/zip-leitor.js';

/** KMZ (KML compactado): o leitor ZIP genérico está em nucleo/util/zip-leitor.js */

/** Texto do KML dentro de um KMZ: doc.kml ou o primeiro .kml */
export async function kmlFromKmz(buf) {
    const ent = zipEntries(buf).filter(x => /\.kml$/i.test(x.name));
    const alvo = ent.find(x => /(^|\/)doc\.kml$/i.test(x.name)) || ent[0];
    if (!alvo) throw new Error('o KMZ não contém um arquivo .kml');
    return new TextDecoder('utf-8').decode(await zipRead(buf, alvo));
}

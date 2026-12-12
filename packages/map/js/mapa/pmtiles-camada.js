import { abrirPmtiles } from '../nucleo/pmtiles-abrir.js';
import { carregarPmtiles } from '../catalogos/pmtiles.js';
import { lerArquivo } from '../persistencia/arquivos.js';

/**
 * Mapa base de um arquivo PMTiles guardado no aparelho (Configurações > Mapa base): o Blob guardado no IndexedDB
 * (persistencia/arquivos.js, chave "mapabase-<id>") é lido por fatias (Blob.slice), só os trechos de cada ladrilho, pela
 * biblioteca pmtiles.js (catalogos/pmtiles.js, cola em nucleo/pmtiles-abrir.js); a camada do Leaflet pede ladrilho a ladrilho
 * e amplia o do zoom máximo acima dele.
 *   await abrirPmtilesDeBlob(blob, chave) → o PMTiles aberto (nucleo/pmtiles-abrir.js)
 *   await camadaPmtiles(id, opcoes Leaflet) → L.TileLayer (lança se o arquivo não está guardado ou não abre)
 */
export const chaveArquivo = (id) => 'mapabase-' + id;

export const abrirPmtilesDeBlob = async (blob, chave) => abrirPmtiles(await carregarPmtiles(), chave, (ini, tam) => blob.slice(ini, ini + tam).arrayBuffer());

export async function camadaPmtiles(id, opcoes) {
    const blob = await lerArquivo(chaveArquivo(id));
    if (!blob) throw new Error('o arquivo PMTiles não está mais guardado neste aparelho; cadastre-o de novo');
    const pm = await abrirPmtilesDeBlob(blob, chaveArquivo(id));
    const Camada = L.TileLayer.extend({
        createTile(coords, done) {
            const img = document.createElement('img');
            img.alt = '';
            img.setAttribute('role', 'presentation');
            pm.ladrilho(coords.z, coords.x, coords.y).then((bytes) => {
                if (!bytes) { done(null, img); return; }   // fora da área: vazio
                const u = URL.createObjectURL(new Blob([bytes], { type: pm.tipo }));
                img.onload = () => { URL.revokeObjectURL(u); done(null, img); };
                img.onerror = () => { URL.revokeObjectURL(u); done(new Error('ladrilho inválido'), img); };
                img.src = u;
            }, (e) => done(e, img));
            return img;
        },
    });
    const [o, s, l, n] = pm.limites;
    const limites = l > o && n > s ? { bounds: L.latLngBounds([s, o], [n, l]) } : {};
    return new Camada('', { ...opcoes, ...limites, minNativeZoom: pm.minzoom, maxNativeZoom: pm.maxzoom });
}

import { ImageTile, TileLayer, createXYZ, transformExtent } from '../../vendor/ol/ol.min.js';
import { abrirPmtiles } from '../nucleo/pmtiles-abrir.js';
import { carregarPmtiles } from '../catalogos/pmtiles.js';
import { lerArquivo } from '../persistencia/arquivos.js';
import { imagemDoBlob } from './ladrilho-imagem.js';

/**
 * Mapa base de um arquivo PMTiles guardado no aparelho (Configurações > Mapa base): o Blob guardado no IndexedDB
 * (persistencia/arquivos.js, chave "mapabase-<id>") é lido por fatias (Blob.slice), só os trechos de cada ladrilho, pela
 * biblioteca pmtiles.js (catalogos/pmtiles.js, cola em nucleo/pmtiles-abrir.js); a camada do OpenLayers pede ladrilho a ladrilho
 * e amplia o do zoom máximo acima dele.
 *   await abrirPmtilesDeBlob(blob, chave) → o PMTiles aberto (nucleo/pmtiles-abrir.js)
 *   await camadaPmtiles(id, crédito) → TileLayer do OpenLayers (lança se o arquivo não está guardado ou não abre)
 */
export const chaveArquivo = (id) => 'mapabase-' + id;

export const abrirPmtilesDeBlob = async (blob, chave) => abrirPmtiles(await carregarPmtiles(), chave, (ini, tam) => blob.slice(ini, ini + tam).arrayBuffer());

export async function camadaPmtiles(id, credito) {
    const blob = await lerArquivo(chaveArquivo(id));
    if (!blob) throw new Error('o arquivo PMTiles não está mais guardado neste aparelho; cadastre-o de novo');
    const pm = await abrirPmtilesDeBlob(blob, chaveArquivo(id));
    const vazio = document.createElement('canvas');   // fora da área do arquivo
    vazio.width = vazio.height = 1;
    const source = new ImageTile({
        tileGrid: createXYZ({ minZoom: pm.minzoom, maxZoom: pm.maxzoom }), attributions: credito,
        loader: async (z, x, y) => { const bytes = await pm.ladrilho(z, x, y); return bytes ? imagemDoBlob(new Blob([bytes], { type: pm.tipo })) : vazio; },
    });
    const [o, s, l, n] = pm.limites;
    return new TileLayer({ source, ...(l > o && n > s ? { extent: transformExtent(pm.limites, 'EPSG:4326', 'EPSG:3857') } : {}) });
}

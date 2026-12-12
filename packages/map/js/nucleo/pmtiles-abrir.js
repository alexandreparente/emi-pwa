/**
 * Cola entre o app e a biblioteca pmtiles.js (vendor/pmtiles, Protomaps; ADR-0015): abre um PMTiles a partir de uma função
 * de leitura por trechos (no app, as fatias do Blob guardado no aparelho; o arquivo nunca vai inteiro para a memória) e
 * entrega o que o mapa base usa. Só imagem (PNG, JPEG, WEBP, AVIF): o PMTiles vetorial é recusado, porque desenhar vetor
 * pede outra biblioteca. Recebe a biblioteca por parâmetro (no app, catalogos/pmtiles.js; nos testes, a mesma, lida no Node).
 *
 *   await abrirPmtiles(lib, chave, ler(início, tamanho) → Promise<ArrayBuffer>)
 *     → { tipo (mime), minzoom, maxzoom, limites: [oeste, sul, leste, norte], metadados, ladrilho(z, x, y) → Promise<Uint8Array|null> }
 *     (lança Error com o motivo, para a tela)
 */
const TIPOS = { 2: 'image/png', 3: 'image/jpeg', 4: 'image/webp', 5: 'image/avif' };

export async function abrirPmtiles(lib, chave, ler) {
    const fonte = { getKey: () => chave, getBytes: async (ini, tam) => ({ data: await ler(ini, tam) }) };
    const p = new lib.PMTiles(fonte);
    let h;
    try { h = await p.getHeader(); } catch (e) { throw new Error('O arquivo não é um PMTiles válido (' + e.message + ').'); }
    if (h.tileType === lib.TileType.Mvt) throw new Error('PMTiles vetorial não é suportado; use um PMTiles de imagem (PNG, JPEG ou WEBP).');
    const tipo = TIPOS[h.tileType];
    if (!tipo) throw new Error('Tipo de ladrilho do PMTiles desconhecido.');
    let metadados = {};
    try { metadados = (await p.getMetadata()) || {}; } catch { metadados = {}; }
    return {
        tipo, minzoom: h.minZoom, maxzoom: h.maxZoom, limites: [h.minLon, h.minLat, h.maxLon, h.maxLat], metadados,
        async ladrilho(z, x, y) {
            if (z < h.minZoom || z > h.maxZoom) return null;
            const r = await p.getZxy(z, x, y);
            return r && r.data ? new Uint8Array(r.data) : null;
        },
    };
}

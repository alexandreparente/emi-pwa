/**
 * Leitor de PMTiles (versão 3) de imagem, sem biblioteca: lê do arquivo só os trechos que precisa (o cabeçalho de 127 bytes,
 * os diretórios e cada ladrilho pedido), por uma função ler(início, tamanho) → Promise<Uint8Array> (no aplicativo, a fatia do
 * Blob guardado; o arquivo nunca vai inteiro para a memória). Especificação: github.com/protomaps/PMTiles (spec/v3).
 *  - ladrilho z/x/y → id na curva de Hilbert de cada zoom (zxyParaId); o diretório raiz e os de folha (run_length 0) levam
 *    ao trecho do ladrilho; diretórios e metadados com compressão interna gzip (DecompressionStream, do navegador) ou nenhuma;
 *  - só imagem (PNG, JPEG, WEBP, AVIF): PMTiles vetorial (MVT) é recusado, porque desenhar vetor pede outra biblioteca.
 *
 *   zxyParaId(z, x, y) → número;  lerCabecalho(bytes) → cabeçalho;  lerDiretorio(bytes) → [{ id, deslocamento, tamanho, repeticoes }]
 *   await abrirPmtiles(ler) → { tipo (mime), minzoom, maxzoom, limites: [oeste, sul, leste, norte], metadados, ladrilho(z, x, y) → Promise<Uint8Array|null> }
 */
const TIPOS = { 2: 'image/png', 3: 'image/jpeg', 4: 'image/webp', 5: 'image/avif' };
const COMPRESSOES = { 0: 'desconhecida', 1: null, 2: 'gzip', 3: 'brotli', 4: 'zstd' };

/** Id do ladrilho: os ladrilhos dos zooms anteriores, mais a posição na curva de Hilbert do zoom */
export function zxyParaId(z, x, y) {
    if (z > 26) throw new Error('zoom acima de 26');
    let id = ((4 ** z) - 1) / 3;
    const n = 2 ** z;
    for (let s = n / 2; s >= 1; s /= 2) {
        const rx = (x & s) > 0 ? 1 : 0, ry = (y & s) > 0 ? 1 : 0;
        id += s * s * ((3 * rx) ^ ry);
        if (ry === 0) {
            if (rx === 1) { x = n - 1 - x; y = n - 1 - y; }
            [x, y] = [y, x];
        }
    }
    return id;
}

/** Inteiro sem sinal de 64 bits (little-endian) como número (exato até 2^53) */
const u64 = (dv, p) => dv.getUint32(p, true) + dv.getUint32(p + 4, true) * 4294967296;

export function lerCabecalho(b) {
    if (b.length < 127 || String.fromCharCode(...b.subarray(0, 7)) !== 'PMTiles') throw new Error('O arquivo não é um PMTiles.');
    if (b[7] !== 3) throw new Error(`PMTiles versão ${b[7]} não suportado (só a versão 3).`);
    const dv = new DataView(b.buffer, b.byteOffset, 127);
    const e7 = (p) => dv.getInt32(p, true) / 1e7;
    return {
        raiz: [u64(dv, 8), u64(dv, 16)], metadados: [u64(dv, 24), u64(dv, 32)], folhas: [u64(dv, 40), u64(dv, 48)], dados: [u64(dv, 56), u64(dv, 64)],
        compressaoInterna: b[97], compressaoLadrilhos: b[98], tipoLadrilho: b[99], minzoom: b[100], maxzoom: b[101],
        limites: [e7(102), e7(106), e7(110), e7(114)],
    };
}

/** Diretório (já descomprimido): número de entradas, depois as diferenças de id, as repetições, os tamanhos e os deslocamentos */
export function lerDiretorio(b) {
    let p = 0;
    const varint = () => {
        let v = 0, m = 1, byte;
        do { byte = b[p++]; if (byte === undefined) throw new Error('diretório do PMTiles truncado'); v += (byte & 0x7f) * m; m *= 128; } while (byte & 0x80);
        return v;
    };
    const n = varint(), e = [];
    let id = 0;
    for (let i = 0; i < n; i++) { id += varint(); e.push({ id, deslocamento: 0, tamanho: 0, repeticoes: 0 }); }
    for (let i = 0; i < n; i++) e[i].repeticoes = varint();
    for (let i = 0; i < n; i++) e[i].tamanho = varint();
    for (let i = 0; i < n; i++) {
        const v = varint();
        e[i].deslocamento = v === 0 && i > 0 ? e[i - 1].deslocamento + e[i - 1].tamanho : v - 1;
    }
    return e;
}

/** Entrada que contém o id (a última com id menor ou igual; o ladrilho, se dentro das repetições; a folha, sempre), ou null */
function procurar(entradas, id) {
    let a = 0, z = entradas.length - 1;
    while (a <= z) {
        const m = (a + z) >> 1;
        if (entradas[m].id === id) return entradas[m];
        if (entradas[m].id < id) a = m + 1; else z = m - 1;
    }
    const e = entradas[z];
    if (!e) return null;
    if (e.repeticoes === 0) return e;
    return id - e.id < e.repeticoes ? e : null;
}

async function descomprimir(bytes, codigo) {
    if (codigo === 1) return bytes;
    if (codigo !== 2) throw new Error(`Compressão ${COMPRESSOES[codigo] || codigo} do PMTiles não suportada (só gzip ou nenhuma).`);
    const fluxo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

export async function abrirPmtiles(ler) {
    const c = lerCabecalho(await ler(0, 127));
    if (c.tipoLadrilho === 1) throw new Error('PMTiles vetorial não é suportado; use um PMTiles de imagem (PNG, JPEG ou WEBP).');
    const tipo = TIPOS[c.tipoLadrilho];
    if (!tipo) throw new Error('Tipo de ladrilho do PMTiles desconhecido.');
    const diretorios = new Map();   // deslocamento absoluto → entradas (a raiz e as folhas já lidas)
    const diretorio = (ini, tam) => {
        if (!diretorios.has(ini)) diretorios.set(ini, ler(ini, tam).then(b => descomprimir(b, c.compressaoInterna)).then(lerDiretorio));
        return diretorios.get(ini);
    };
    let metadados = {};
    if (c.metadados[1]) {
        try { metadados = JSON.parse(new TextDecoder().decode(await descomprimir(await ler(...c.metadados), c.compressaoInterna))) || {}; } catch { metadados = {}; }
    }
    await diretorio(...c.raiz);   // confere a raiz já ao abrir
    return {
        tipo, minzoom: c.minzoom, maxzoom: c.maxzoom, limites: c.limites, metadados,
        async ladrilho(z, x, y) {
            if (z < c.minzoom || z > c.maxzoom) return null;
            const id = zxyParaId(z, x, y);
            let ini = c.raiz[0], tam = c.raiz[1];
            for (let nivel = 0; nivel < 4; nivel++) {   // a raiz e até 3 níveis de folha (a especificação usa no máximo 3)
                const e = procurar(await diretorio(ini, tam), id);
                if (!e) return null;
                if (e.repeticoes > 0) return descomprimir(await ler(c.dados[0] + e.deslocamento, e.tamanho), c.compressaoLadrilhos);
                ini = c.folhas[0] + e.deslocamento; tam = e.tamanho;
            }
            return null;
        },
    };
}

/**
 * Leitor ZIP mínimo para KMZ (diretório central + deflate bruto via DecompressionStream, nativo do
 * Chrome e do Node ≥ 18). Só lê; não valida CRC nem suporta ZIP64 ou arquivos criptografados.
 */
const u16 = (v, o) => v.getUint16(o, true);
const u32 = (v, o) => v.getUint32(o, true);

/** Lista as entradas: [{ name, method, compSize, offset }] */
export function zipEntries(buf) {
    const v = new DataView(buf);
    let e = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (u32(v, i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('não é um arquivo ZIP/KMZ válido');
    const total = u16(v, e + 10);
    let p = u32(v, e + 16);
    const out = [];
    for (let i = 0; i < total; i++) {
        if (u32(v, p) !== 0x02014b50) throw new Error('diretório do ZIP corrompido');
        const nameLen = u16(v, p + 28), extraLen = u16(v, p + 30), commentLen = u16(v, p + 32);
        out.push({
            method: u16(v, p + 10), compSize: u32(v, p + 20), offset: u32(v, p + 42),
            name: new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLen))
        });
        p += 46 + nameLen + extraLen + commentLen;
    }
    return out;
}

/** Conteúdo (bytes) de uma entrada */
export async function zipRead(buf, entry) {
    const v = new DataView(buf);
    if (u32(v, entry.offset) !== 0x04034b50) throw new Error('entrada do ZIP corrompida');
    const start = entry.offset + 30 + u16(v, entry.offset + 26) + u16(v, entry.offset + 28);
    const data = new Uint8Array(buf, start, entry.compSize);
    if (entry.method === 0) return data;
    if (entry.method !== 8) throw new Error('compressão do ZIP não suportada (' + entry.method + ')');
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Texto do KML dentro de um KMZ: doc.kml ou o primeiro .kml */
export async function kmlFromKmz(buf) {
    const ent = zipEntries(buf).filter(x => /\.kml$/i.test(x.name));
    const alvo = ent.find(x => /(^|\/)doc\.kml$/i.test(x.name)) || ent[0];
    if (!alvo) throw new Error('o KMZ não contém um arquivo .kml');
    return new TextDecoder('utf-8').decode(await zipRead(buf, alvo));
}

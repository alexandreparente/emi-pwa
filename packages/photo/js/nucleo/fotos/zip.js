/**
 * Fotos de um arquivo .zip, sem biblioteca: lê o diretório central do pacote e extrai cada entrada guardada sem
 * compressão (método 0) ou com deflate (método 8, por DecompressionStream 'deflate-raw', que o navegador e o Node têm).
 * Serve ao Android, que retira a localização (GPS) e o nome original das fotos que entrega ao navegador: dentro de um
 * .zip, a foto chega inteira. As pastas do pacote viram o caminho relativo da foto (webkitRelativePath), como no
 * "Selecionar Pasta", e por isso viram seções do relatório. Sem ZIP64 (pacotes acima de 4 GB) nem criptografia.
 *
 * Recebe: o .zip (Blob ou File) e `aceitar(nome)`, que diz quais arquivos interessam (ex.: só JPEG).
 * Devolve: File[] com o nome original, a data do pacote e o caminho relativo; as entradas que não interessam, as
 * pastas, os restos do macOS (__MACOSX/, ._*) e os métodos de compressão desconhecidos ficam de fora.
 */

const ASSINATURA_FIM = 0x06054b50;      // fim do diretório central
const ASSINATURA_CENTRAL = 0x02014b50;  // entrada do diretório central
const ASSINATURA_LOCAL = 0x04034b50;    // cabeçalho local de cada arquivo
const MAX_COMENTARIO = 0xffff;          // o fim do diretório fica nos últimos 22 + 65535 bytes

/** Data e hora do DOS (as do .zip, na hora local) → milissegundos */
export function dataDoDos(data, hora) {
    const dia = data & 31, mes = (data >> 5) & 15, ano = 1980 + (data >> 9);
    return new Date(ano, Math.max(0, mes - 1), dia || 1, hora >> 11, (hora >> 5) & 63, (hora & 31) * 2).getTime();
}

/** Nome de uma entrada, lido como UTF-8 (os nomes ASCII não mudam) */
const texto = (bytes) => new TextDecoder('utf-8').decode(bytes);

/** Entradas do diretório central: { caminho, metodo, tamanho, offset, data } */
async function lerDiretorio(zip) {
    const ini = Math.max(0, zip.size - 22 - MAX_COMENTARIO);
    const fim = new DataView(await zip.slice(ini).arrayBuffer());
    let p = -1;
    for (let i = fim.byteLength - 22; i >= 0; i--) if (fim.getUint32(i, true) === ASSINATURA_FIM) { p = i; break; }
    if (p < 0) throw new Error('O arquivo não é um .zip válido.');
    const total = fim.getUint16(p + 10, true), tamDir = fim.getUint32(p + 12, true), iniDir = fim.getUint32(p + 16, true);
    if (iniDir === 0xffffffff || total === 0xffff) throw new Error('O .zip é grande demais (ZIP64): divida as fotos em pacotes menores.');
    const dir = new DataView(await zip.slice(iniDir, iniDir + tamDir).arrayBuffer());
    const entradas = [];
    for (let q = 0, n = 0; n < total && q + 46 <= dir.byteLength; n++) {
        if (dir.getUint32(q, true) !== ASSINATURA_CENTRAL) throw new Error('O diretório do .zip está corrompido.');
        const flags = dir.getUint16(q + 8, true), metodo = dir.getUint16(q + 10, true);
        const hora = dir.getUint16(q + 12, true), data = dir.getUint16(q + 14, true);
        const tamanho = dir.getUint32(q + 20, true);
        const lNome = dir.getUint16(q + 28, true), lExtra = dir.getUint16(q + 30, true), lComent = dir.getUint16(q + 32, true);
        const offset = dir.getUint32(q + 42, true);
        const bytes = new Uint8Array(dir.buffer, dir.byteOffset + q + 46, lNome);
        entradas.push({ caminho: texto(bytes).replace(/\\/g, '/'), cifrado: !!(flags & 1), metodo, tamanho, offset, data: dataDoDos(data, hora) });
        q += 46 + lNome + lExtra + lComent;
    }
    return entradas;
}

/** Bytes de uma entrada, descomprimidos */
async function extrair(zip, e) {
    const cab = new DataView(await zip.slice(e.offset, e.offset + 30).arrayBuffer());
    if (cab.getUint32(0, true) !== ASSINATURA_LOCAL) throw new Error('Entrada do .zip corrompida: ' + e.caminho);
    const ini = e.offset + 30 + cab.getUint16(26, true) + cab.getUint16(28, true);
    const dados = zip.slice(ini, ini + e.tamanho);
    if (e.metodo === 0) return dados;
    return new Response(dados.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
}

/** Resto do macOS ou pasta: não é arquivo do usuário */
const ehLixo = (caminho) => caminho.endsWith('/') || caminho.startsWith('__MACOSX/') || /(^|\/)\._/.test(caminho) || /(^|\/)\.DS_Store$/.test(caminho);

/**
 * Pasta raiz do caminho relativo: a pasta única do pacote, se todas as fotos estão dentro dela (o .zip de uma pasta),
 * senão o nome do .zip (sem a extensão), que faz o papel da pasta escolhida no "Selecionar Pasta".
 */
function caminhos(lista, nomeZip) {
    const topos = new Set(lista.map(c => (c.includes('/') ? c.split('/')[0] : '')));
    const unica = topos.size === 1 && !topos.has('');
    const raiz = (nomeZip || 'fotos').replace(/\.zip$/i, '');
    return lista.map(c => (unica ? c : raiz + '/' + c));
}

/**
 * Fotos de um .zip.
 * @param {Blob & {name?: string}} zip
 * @param {(nome: string) => boolean} aceitar
 * @returns {Promise<File[]>}
 */
export async function lerZip(zip, aceitar) {
    const entradas = (await lerDiretorio(zip)).filter(e => !ehLixo(e.caminho) && !e.cifrado && (e.metodo === 0 || e.metodo === 8) && aceitar(e.caminho.split('/').pop()));
    const rel = caminhos(entradas.map(e => e.caminho), zip.name);
    const fotos = [];
    for (let i = 0; i < entradas.length; i++) {
        const e = entradas[i], nome = e.caminho.split('/').pop();
        const f = new File([await extrair(zip, e)], nome, { type: 'image/jpeg', lastModified: e.data });
        Object.defineProperty(f, 'webkitRelativePath', { value: rel[i] });
        fotos.push(f);
    }
    return fotos;
}

/** O arquivo é um .zip? (pela extensão ou pelo tipo) */
export const ehZip = (f) => /\.zip$/i.test(f.name || '') || f.type === 'application/zip' || f.type === 'application/x-zip-compressed';

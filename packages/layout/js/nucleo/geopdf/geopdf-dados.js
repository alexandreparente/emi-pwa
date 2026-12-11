/**
 * Dados do GeoPDF gravados no próprio PDF: o plano de georreferenciamento (`planoGeorref`, em georref.js) vira uma
 * sequência de bits, que a impressão grava nas marcas de dados (geopdf-marcas.js), e volta a ser o plano na leitura do PDF.
 *
 *   codificarPlano(plano) → bits (0/1)    plano = { dims: {w, h}, total, zona, sul, mapas: [{ pagina, retangulo: {x, y, w, h}, quadro: {x0, x1, y0, y1} }] }
 *   decodificarPlano(lerBit) → { plano } | { erro }     lerBit(i) devolve 0, 1 ou -1 (marca ausente ou ilegível)
 *
 * Formato (versão 1), do bit mais significativo ao menos:
 *   versão 4 · zona 6 · sul 1 · papel w 14 e h 14 (0,1 mm) · total de páginas 8 · número de mapas 4
 *   por mapa: página 6 · retângulo x, y, w, h 17 cada (0,01 mm) · quadro x0, x1, y0, y1 31 cada (cm, somados 1000 km)
 *   CRC-16 (CCITT) de tudo o que vem antes
 * Cerca de 200 bits por mapa: um layout com dois mapas ocupa 7 linhas da grade.
 */
const VERSAO = 1, MAX_MAPAS = 15;
const CABECALHO = [['versao', 4], ['zona', 6], ['sul', 1], ['w', 14], ['h', 14], ['total', 8], ['mapas', 4]];
const RET = 17, UTM = 31, PAGINA = 6, CRC = 16;
const BITS_MAPA = PAGINA + 4 * RET + 4 * UTM;
const DESLOC_UTM = 1e8;   // cm: o quadro pode ter coordenadas negativas (mapa fora da zona) e chegar a 10 000 km (hemisfério sul)

const BITS_CABECALHO = CABECALHO.reduce((s, [, n]) => s + n, 0);

function escrever(bits, valor, n) {
    const v = Math.round(valor);
    if (!(v >= 0 && v < 2 ** n)) throw new Error(`valor fora do intervalo do GeoPDF: ${valor} em ${n} bits`);
    for (let i = n - 1; i >= 0; i--) bits.push(Math.floor(v / 2 ** i) % 2);
}

function ler(bits, pos, n) {
    let v = 0;
    for (let i = 0; i < n; i++) v = v * 2 + bits[pos + i];
    return v;
}

/** CRC-16/CCITT-FALSE dos bits */
export function crc16(bits) {
    let crc = 0xffff;
    for (const b of bits) {
        const topo = (crc >> 15) & 1;
        crc = (crc << 1) & 0xffff;
        if (topo ^ b) crc ^= 0x1021;
    }
    return crc;
}

/** Bits do plano; `null` se o plano não couber no formato (mais de 15 mapas ou valores fora dos limites) */
export function codificarPlano(plano) {
    if (!plano || plano.mapas.length > MAX_MAPAS) return null;
    const bits = [];
    try {
        const cab = { versao: VERSAO, zona: plano.zona, sul: plano.sul ? 1 : 0, w: plano.dims.w * 10, h: plano.dims.h * 10, total: plano.total, mapas: plano.mapas.length };
        CABECALHO.forEach(([k, n]) => escrever(bits, cab[k], n));
        plano.mapas.forEach(m => {
            escrever(bits, m.pagina, PAGINA);
            ['x', 'y', 'w', 'h'].forEach(k => escrever(bits, m.retangulo[k] * 100, RET));
            ['x0', 'x1', 'y0', 'y1'].forEach(k => escrever(bits, m.quadro[k] * 100 + DESLOC_UTM, UTM));
        });
    } catch { return null; }
    escrever(bits, crc16(bits), CRC);
    return bits;
}

/** Plano lido dos bits; `erro` explica por que não deu (marca ilegível, formato desconhecido ou dados corrompidos) */
export function decodificarPlano(lerBit) {
    const bits = [];
    const pegar = (n) => {
        for (let i = 0; i < n; i++) {
            const b = lerBit(bits.length);
            if (b !== 0 && b !== 1) return false;
            bits.push(b);
        }
        return true;
    };
    if (!pegar(BITS_CABECALHO)) return { erro: 'sem-dados' };
    const cab = {};
    CABECALHO.reduce((pos, [k, n]) => { cab[k] = ler(bits, pos, n); return pos + n; }, 0);
    if (cab.versao !== VERSAO) return { erro: 'versao' };
    if (!pegar(cab.mapas * BITS_MAPA + CRC)) return { erro: 'ilegivel' };
    const corpo = bits.slice(0, bits.length - CRC);
    if (crc16(corpo) !== ler(bits, corpo.length, CRC)) return { erro: 'corrompido' };
    let pos = BITS_CABECALHO;
    const pega = (n) => { const v = ler(bits, pos, n); pos += n; return v; };
    const mapas = Array.from({ length: cab.mapas }, () => {
        const pagina = pega(PAGINA);
        const [x, y, w, h] = [0, 0, 0, 0].map(() => pega(RET) / 100);
        const [x0, x1, y0, y1] = [0, 0, 0, 0].map(() => (pega(UTM) - DESLOC_UTM) / 100);
        return { pagina, retangulo: { x, y, w, h }, quadro: { x0, x1, y0, y1 } };
    });
    return { plano: { dims: { w: cab.w / 10, h: cab.h / 10 }, total: cab.total, zona: cab.zona, sul: cab.sul === 1, mapas }, bits };
}

/* PMTiles (Node): a cola com a biblioteca pmtiles.js (vendor/pmtiles, ADR-0015) lê os arquivos de teste (diretório raiz
 * com gzip; diretório de folha sem compressão): tipo, zooms, limites, metadados (atribuição), ladrilhos por z/x/y (cores),
 * fora da área ou do zoom null; vetorial e arquivo que não é PMTiles recusados; lê por trechos (os primeiros 16 KB e cada ladrilho), nunca o arquivo inteiro
 * (nucleo/pmtiles-abrir.js). */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const { afirmar, modulo, RAIZ } = require('../lib');

const FIX = path.join(__dirname, '..', 'fixtures');
/** Leitura por trechos de um arquivo de teste, anotando o maior trecho pedido */
function leitor(nome) {
    const b = fs.readFileSync(path.join(FIX, nome)), r = { maior: 0, total: b.length };
    r.ler = async (ini, tam) => { r.maior = Math.max(r.maior, tam); const c = b.subarray(ini, ini + tam); return c.buffer.slice(c.byteOffset, c.byteOffset + c.byteLength); };
    return r;
}
const cor = (b) => { const B = Buffer.from(b), i = B.indexOf('IDAT'); return [...zlib.inflateSync(B.subarray(i + 4, i + 4 + B.readUInt32BE(i - 4))).subarray(1, 4)]; };
const recusa = async (p, re, msg) => { let e = null; try { await p; } catch (x) { e = x; } afirmar.ok(e && re.test(e.message), `${msg}: ${e ? e.message : 'não recusou'}`); };

module.exports = {
    nome: 'PMTiles pela pmtiles.js: diretórios (raiz, folha, gzip), metadados, ladrilhos por z/x/y; vetorial recusado; só trechos',
    async run() {
        if (!globalThis.pmtiles) vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'vendor/pmtiles/pmtiles.js'), 'utf8') + ';globalThis.pmtiles = pmtiles;');
        const lib = globalThis.pmtiles;
        const { abrirPmtiles } = await modulo('js/nucleo/pmtiles-abrir.js');
        for (const nome of ['mapa.pmtiles', 'mapa-folha.pmtiles']) {
            const l = leitor(nome);
            const p = await abrirPmtiles(lib, nome, l.ler);
            afirmar.igual([p.tipo, p.minzoom, p.maxzoom], ['image/png', 9, 10], `${nome}: tipo e zooms`);
            afirmar.perto(p.limites[0], -48.164062, 1e-6, `${nome}: limite oeste`);
            afirmar.igual(cor(await p.ladrilho(10, 375, 557)), [220, 30, 30], `${nome}: 10/375/557 vermelho`);
            afirmar.igual(cor(await p.ladrilho(10, 376, 558)), [30, 30, 220], `${nome}: 10/376/558 azul`);
            afirmar.igual(cor(await p.ladrilho(9, 187, 278)), [30, 160, 30], `${nome}: 9/187/278 verde`);
            afirmar.igual([await p.ladrilho(10, 374, 557), await p.ladrilho(8, 93, 139), await p.ladrilho(11, 750, 1114)], [null, null, null], `${nome}: fora da área e dos zooms, null`);
            afirmar.ok(l.maior <= 16384, `${nome}: lê por trechos, o maior é a leitura inicial da biblioteca, até 16 KB (${l.maior} bytes)`);
        }
        afirmar.igual((await abrirPmtiles(lib, 'm', leitor('mapa.pmtiles').ler)).metadados.attribution, '© Teste PMTiles', 'metadados com gzip: atribuição');
        await recusa(abrirPmtiles(lib, 'v', leitor('vetorial.pmtiles').ler), /vetorial/, 'vetorial recusado');
        await recusa(abrirPmtiles(lib, 't', leitor('ortofoto-teste.tif').ler), /não é um PMTiles/, 'arquivo que não é PMTiles');
    },
};

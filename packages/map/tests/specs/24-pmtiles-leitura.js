/* PMTiles (Node): id na curva de Hilbert (os valores da especificação), cabeçalho, diretório raiz com e sem compressão gzip,
 * diretório de folha, metadados (atribuição), ladrilhos por z/x/y (cores do arquivo de teste), fora da área ou do zoom null;
 * vetorial e arquivo que não é PMTiles recusados; lê só trechos (nunca o arquivo inteiro) (nucleo/pmtiles.js). */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { afirmar, modulo } = require('../lib');

const FIX = path.join(__dirname, '..', 'fixtures');
/** Leitura por trechos de um arquivo de teste, anotando o maior trecho pedido */
function leitor(nome) {
    const b = fs.readFileSync(path.join(FIX, nome)), r = { maior: 0, total: b.length };
    r.ler = async (ini, tam) => { r.maior = Math.max(r.maior, tam); return new Uint8Array(b.subarray(ini, ini + tam)); };
    return r;
}
const cor = (b) => { const B = Buffer.from(b), i = B.indexOf('IDAT'); return [...zlib.inflateSync(B.subarray(i + 4, i + 4 + B.readUInt32BE(i - 4))).subarray(1, 4)]; };
const recusa = async (p, re, msg) => { let e = null; try { await p; } catch (x) { e = x; } afirmar.ok(e && re.test(e.message), `${msg}: ${e ? e.message : 'não recusou'}`); };

module.exports = {
    nome: 'PMTiles: Hilbert, cabeçalho, diretórios (raiz, folha, gzip), metadados, ladrilhos por z/x/y; vetorial recusado',
    async run() {
        const { zxyParaId, abrirPmtiles } = await modulo('js/nucleo/pmtiles.js');
        afirmar.igual([zxyParaId(0, 0, 0), zxyParaId(1, 0, 0), zxyParaId(1, 0, 1), zxyParaId(1, 1, 1), zxyParaId(1, 1, 0), zxyParaId(2, 0, 0)], [0, 1, 2, 3, 4, 5], 'ids dos zooms 0 a 2');
        afirmar.igual(zxyParaId(12, 3423, 1763), 19078479, 'id de 12/3423/1763 (o do teste da especificação)');

        for (const nome of ['mapa.pmtiles', 'mapa-folha.pmtiles']) {
            const l = leitor(nome);
            const p = await abrirPmtiles(l.ler);
            afirmar.igual([p.tipo, p.minzoom, p.maxzoom], ['image/png', 9, 10], `${nome}: tipo e zooms`);
            afirmar.perto(p.limites[0], -48.164062, 1e-6, `${nome}: limite oeste`);
            afirmar.igual(cor(await p.ladrilho(10, 375, 557)), [220, 30, 30], `${nome}: 10/375/557 vermelho`);
            afirmar.igual(cor(await p.ladrilho(10, 376, 558)), [30, 30, 220], `${nome}: 10/376/558 azul`);
            afirmar.igual(cor(await p.ladrilho(9, 187, 278)), [30, 160, 30], `${nome}: 9/187/278 verde`);
            afirmar.igual([await p.ladrilho(10, 374, 557), await p.ladrilho(8, 93, 139), await p.ladrilho(11, 750, 1114)], [null, null, null], `${nome}: fora da área e dos zooms, null`);
            afirmar.ok(l.maior < l.total, `${nome}: lê só trechos (maior ${l.maior} de ${l.total} bytes)`);
        }
        afirmar.igual((await abrirPmtiles(leitor('mapa.pmtiles').ler)).metadados.attribution, '© Teste PMTiles', 'metadados com gzip: atribuição');
        await recusa(abrirPmtiles(leitor('vetorial.pmtiles').ler), /vetorial/, 'vetorial recusado');
        await recusa(abrirPmtiles(leitor('ortofoto-teste.tif').ler), /não é um PMTiles/, 'arquivo que não é PMTiles');
    },
};

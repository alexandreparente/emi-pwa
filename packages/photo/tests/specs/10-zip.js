/* Fotos de um .zip (nucleo/fotos/fotos-zip.js): entradas guardadas (método 0) e com deflate (método 8), com e sem pastas;
   o que não é JPEG, as pastas e os restos do macOS ficam de fora; a pasta única do pacote ou o nome do .zip viram a
   raiz do caminho relativo, que dá as seções do relatório. */
const zlib = require('zlib');
const path = require('path');
const { pathToFileURL } = require('url');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');

/** .zip mínimo: [{ nome, dados, deflate }] (data fixa: 03/12/2026 14:30:12) */
function montarZip(itens) {
    const locais = [], centrais = [];
    let offset = 0;
    const hora = (14 << 11) | (30 << 5) | 6, data = ((2026 - 1980) << 9) | (12 << 5) | 3;
    for (const it of itens) {
        const nome = Buffer.from(it.nome, 'utf8'), bruto = Buffer.from(it.dados || '');
        const comp = it.deflate ? zlib.deflateRawSync(bruto) : bruto;
        const loc = Buffer.alloc(30);
        loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(0x800, 6); loc.writeUInt16LE(it.deflate ? 8 : 0, 8);
        loc.writeUInt16LE(hora, 10); loc.writeUInt16LE(data, 12); loc.writeUInt32LE(comp.length, 18); loc.writeUInt32LE(bruto.length, 22); loc.writeUInt16LE(nome.length, 26);
        const cen = Buffer.alloc(46);
        cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x800, 8); cen.writeUInt16LE(it.deflate ? 8 : 0, 10);
        cen.writeUInt16LE(hora, 12); cen.writeUInt16LE(data, 14); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(bruto.length, 24); cen.writeUInt16LE(nome.length, 28); cen.writeUInt32LE(offset, 42);
        locais.push(loc, nome, comp); centrais.push(cen, nome);
        offset += 30 + nome.length + comp.length;
    }
    const dir = Buffer.concat(centrais), fim = Buffer.alloc(22);
    fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(itens.length, 8); fim.writeUInt16LE(itens.length, 10); fim.writeUInt32LE(dir.length, 12); fim.writeUInt32LE(offset, 16);
    return Buffer.concat([...locais, dir, fim]);
}

module.exports = {
    nome: 'Fotos de um .zip: guardadas e com deflate, com e sem pastas, só JPEG',
    async run() {
        const { lerZip, ehZip, dataDoDos } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/fotos/fotos-zip.js')).href);
        const jpeg = (n) => /\.jpe?g$/i.test(n);
        const foto = 'JPEG ' + 'x'.repeat(500);
        // sem pastas: a raiz é o nome do .zip
        const solto = new File([montarZip([{ nome: 'IMG_1.jpg', dados: foto }, { nome: 'IMG_2.JPEG', dados: foto, deflate: true }, { nome: 'leia.txt', dados: 'x' }])], 'Campo 3.zip');
        const a = await lerZip(solto, jpeg);
        afirmar.igual(a.map(f => f.webkitRelativePath), ['Campo 3/IMG_1.jpg', 'Campo 3/IMG_2.JPEG'], 'sem pastas: raiz = nome do .zip; .txt ignorado');
        afirmar.igual(await a[1].text(), foto, 'deflate descomprimido');
        afirmar.igual(await a[0].text(), foto, 'guardado sem compressão');
        afirmar.igual(a[0].name, 'IMG_1.jpg', 'nome original');
        afirmar.igual(a[0].lastModified, dataDoDos(((2026 - 1980) << 9) | (12 << 5) | 3, (14 << 11) | (30 << 5) | 6), 'data do pacote');
        afirmar.igual(new Date(a[0].lastModified).getFullYear(), 2026, 'data DOS lida');
        // .zip de uma pasta: a pasta única é a raiz, as subpastas são seções; restos do macOS e pastas ficam de fora
        const pasta = new File([montarZip([
            { nome: 'Relatório/' }, { nome: 'Relatório/Área 1/a.jpg', dados: foto, deflate: true }, { nome: 'Relatório/Área 2/b.jpg', dados: foto },
            { nome: '__MACOSX/Relatório/._a.jpg', dados: 'x' }, { nome: 'Relatório/Área 1/._c.jpg', dados: 'x' }
        ])], 'r.zip');
        afirmar.igual((await lerZip(pasta, jpeg)).map(f => f.webkitRelativePath), ['Relatório/Área 1/a.jpg', 'Relatório/Área 2/b.jpg'], 'pasta única como raiz, nomes UTF-8');
        // várias pastas no topo: o nome do .zip vira a raiz
        const varias = new File([montarZip([{ nome: 'A/a.jpg', dados: foto }, { nome: 'B/b.jpg', dados: foto }])], 'lote.zip');
        afirmar.igual((await lerZip(varias, jpeg)).map(f => f.webkitRelativePath), ['lote/A/a.jpg', 'lote/B/b.jpg'], 'várias pastas: raiz = nome do .zip');
        let erro = '';
        try { await lerZip(new File(['não é zip'], 'x.zip'), jpeg); } catch (e) { erro = e.message; }
        afirmar.ok(/não é um \.zip válido/.test(erro), 'arquivo que não é .zip');
        afirmar.ok(ehZip({ name: 'a.ZIP' }) && ehZip({ name: 'x', type: 'application/zip' }) && !ehZip({ name: 'a.jpg', type: 'image/jpeg' }), 'ehZip');
    }
};

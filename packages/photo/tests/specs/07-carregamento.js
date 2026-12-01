/* Carregamento das fotos: metadados lidos uma vez por arquivo (lerMetadados) e um só trecho do JPEG para EXIF e XMP. */
const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const ler = (a) => fs.readFileSync(path.join(RAIZ, a), 'utf8');
const importar = (a) => import(pathToFileURL(path.join(RAIZ, a)).href);

module.exports = {
    nome: 'Carregamento: metadados lidos uma vez por arquivo, de um só trecho do JPEG',
    async run() {
        const { lerMetadados } = await importar('js/nucleo/fotos/exif-reader.js');
        globalThis.EXIF = { readFromBinaryFile: () => ({ GPSImgDirection: 90 }) };
        const xmp = '<x drone-dji:GimbalYawDegree="45.5" drone-dji:RelativeAltitude="+80.2"/>';
        const foto = new Blob([xmp]);
        let fatias = 0;
        const arquivo = { size: foto.size, slice: (...a) => { fatias++; return foto.slice(...a); }, arrayBuffer: () => foto.arrayBuffer() };
        const p1 = lerMetadados(arquivo), p2 = lerMetadados(arquivo);
        afirmar.ok(p1 === p2, 'o mesmo arquivo é lido uma vez');
        const m = await p1;
        afirmar.igual(fatias, 1, 'um só trecho para EXIF e XMP');
        afirmar.igual([m.heading, m.relativeAltitude], [45.5, 80.2], 'XMP lido do mesmo trecho');
        const sumido = { size: 10, slice: () => ({ arrayBuffer: () => Promise.reject(new Error('NotReadableError')) }) };
        afirmar.igual((await lerMetadados(sumido)).latitude, null, 'arquivo ilegível fica sem metadados, sem erro');
        delete globalThis.EXIF;

        afirmar.ok(ler('js/fotos/info.js').includes('lerMetadados(file)'), 'selecionar a foto reaproveita os metadados');
    }
};

/* GPS zerado: o Android entrega ao navegador a foto com os bytes da localização zerados (frações 0/0). A leitura do EXIF
   (nucleo/fotos/exif-reader.js) trata como foto sem GPS, marcada em gpsZerado, em vez de devolver NaN (que virava
   endereços de bloco de mapa inválidos e o aviso enganoso de CORS). */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { pathToFileURL } = require('url');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');

/** JPEG mínimo só com o bloco EXIF (APP1) e o IFD de GPS: latitude e longitude em graus, minutos e segundos */
function jpegComGps(lat, lon, refLat = 'S', refLon = 'W') {
    const ent = [];   // [tag, tipo, contagem, valor ou deslocamento]
    const b = Buffer.alloc(200);
    let p = 0;
    b.write('II', 0); b.writeUInt16LE(42, 2); b.writeUInt32LE(8, 4);   // TIFF little endian, IFD0 em 8
    // IFD0: uma entrada, o ponteiro do GPS (34853) para o deslocamento 26
    b.writeUInt16LE(1, 8); b.writeUInt16LE(34853, 10); b.writeUInt16LE(4, 12); b.writeUInt32LE(1, 14); b.writeUInt32LE(26, 18); b.writeUInt32LE(0, 22);
    // IFD do GPS em 26: 4 entradas (12 bytes cada) + próximo; os valores racionais depois, em 26 + 2 + 48 + 4 = 80
    p = 26; b.writeUInt16LE(4, p); p += 2;
    const racionais = 80;
    const entrada = (tag, tipo, n, valor, ascii) => { b.writeUInt16LE(tag, p); b.writeUInt16LE(tipo, p + 2); b.writeUInt32LE(n, p + 4); if (ascii !== undefined) b.write(ascii, p + 8); else b.writeUInt32LE(valor, p + 8); p += 12; };
    entrada(1, 2, 2, 0, refLat + '\0'); entrada(2, 5, 3, racionais); entrada(3, 2, 2, 0, refLon + '\0'); entrada(4, 5, 3, racionais + 24);
    b.writeUInt32LE(0, p);
    [...lat, ...lon].forEach(([n, d], i) => { b.writeUInt32LE(n, racionais + 8 * i); b.writeUInt32LE(d, racionais + 8 * i + 4); });
    const tiff = b.subarray(0, racionais + 48);
    const app1 = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff]);
    const tam = Buffer.alloc(2); tam.writeUInt16BE(app1.length + 2);
    return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1]), tam, app1, Buffer.from([0xff, 0xd9])]);
}
const arquivo = (buf) => ({ size: buf.length, slice: (a, z) => ({ arrayBuffer: async () => buf.buffer.slice(buf.byteOffset + a, buf.byteOffset + Math.min(z, buf.length)) }) });

module.exports = {
    nome: 'GPS zerado pelo sistema: foto sem GPS, marcada (sem NaN nas coordenadas)',
    async run() {
        vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'vendor/exif-js/exif.js'), 'utf8'));   // define o EXIF global, como o app.html
        const { extractExifAndXmp } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/fotos/exif-reader.js')).href);
        const boa = await extractExifAndXmp(arquivo(jpegComGps([[8, 1], [8, 1], [24, 1]], [[36, 1], [4, 1], [30, 1]])));
        afirmar.ok(Math.abs(boa.latitude + 8.14) < 1e-6 && Math.abs(boa.longitude + 36.075) < 1e-6 && !boa.gpsZerado, 'GPS normal lido');
        const zero = [[0, 0], [0, 0], [0, 0]];
        const zerada = await extractExifAndXmp(arquivo(jpegComGps(zero, zero)));
        afirmar.ok(zerada.latitude === null && zerada.longitude === null && zerada.gpsZerado === true, 'frações 0/0: sem GPS, marcada');
        const nula = [[0, 1], [0, 1], [0, 1]];
        const ilha = await extractExifAndXmp(arquivo(jpegComGps(nula, nula, 'N', 'E')));
        afirmar.ok(ilha.latitude === null && ilha.gpsZerado === true, '0°, 0°: sem GPS, marcada');
    }
};

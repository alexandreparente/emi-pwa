const vm = require('vm'), fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* GeoTIFF/COG com máscara de transparência interna (fixtures/cog-mascara.tif: 512 × 512 px de 10 m, metade azul e metade
 * amarela, com níveis reduzidos, gerado pelo GDAL): cada nível tem uma máscara do mesmo tamanho, gravada como outra imagem
 * do arquivo, e a leitura tem de pegar a imagem, não a máscara (nucleo/raster/cog.js). Roda no Node. */
module.exports = {
    nome: 'GeoTIFF com máscara interna: lê a imagem do nível certo, não a máscara',
    async run() {
        if (!globalThis.GeoTIFF) for (const f of ['base/nucleo/vendor/geotiff/geotiff.js', 'base/nucleo/vendor/proj4/proj4.js']) vm.runInThisContext(fs.readFileSync(path.join(RAIZ, f), 'utf8'));
        const { GeoTIFF, proj4 } = globalThis;
        const { lerRecorte, lerBanda } = await import(pathToFileURL(path.join(RAIZ, 'base/nucleo/raster/cog.js')).href);
        const buf = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'cog-mascara.tif'));
        const fonte = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);

        // o arquivo tem mesmo as máscaras (NewSubfileType com o bit 4): sem elas, o teste não provaria nada
        const tiff = await GeoTIFF.fromArrayBuffer(fonte), tipos = [];
        for (let i = 0; i < await tiff.getImageCount(); i++) tipos.push((await tiff.getImage(i)).fileDirectory.getValue('NewSubfileType') || 0);
        const imagens = tipos.filter(t => !(t & 4)).length;
        afirmar.ok(imagens >= 3 && tipos.filter(t => t & 4).length === imagens, 'imagem, níveis reduzidos e uma máscara para cada (' + tipos.join(', ') + ')');

        const quadro = { x0: 500000, y0: 9194880, x1: 505120, y1: 9200000 };   // a imagem inteira
        for (const [dw, nivel] of [[512, 0], [256, 1], [128, 2]]) {
            const p = { fonte, quadro, zona: 25, sul: true, dw, dh: dw, GeoTIFF, proj4 };
            const r = await lerRecorte(p), px = (x, y) => [...r.rgba.slice((y * dw + x) * 4, (y * dw + x) * 4 + 4)];
            afirmar.igual(r.nivel, nivel, `saída de ${dw} px: nível ${nivel}`);
            afirmar.igual(px(dw / 4, dw / 2), [0, 0, 230, 255], `saída de ${dw} px: metade azul`);
            afirmar.igual(px(3 * dw / 4, dw / 2), [230, 200, 0, 255], `saída de ${dw} px: metade amarela`);
            const b = await lerBanda(p);
            afirmar.igual(b.valores[(dw / 2) * dw + 3 * dw / 4], 230, `saída de ${dw} px: valor da primeira banda`);
        }
    }
};

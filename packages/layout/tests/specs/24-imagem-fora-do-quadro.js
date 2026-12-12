const vm = require('vm'), fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Imagem georreferenciada que não cobre o quadro do mapa (ex.: ortofoto do município X, e o polígono passa para o
 * município Y): a leitura falha com aviso e a imagem antiga, reprojetada para o quadro anterior, sai do mapa em vez de
 * continuar desenhada fora da sua posição (nucleo/raster/cog.js e nucleo/layout/leitura-imagem.js). Roda no Node. */
module.exports = {
    nome: 'Imagem fora do quadro: não fica desenhada fora da sua posição',
    async run() {
        if (!globalThis.GeoTIFF) for (const f of ['base/nucleo/vendor/geotiff/geotiff.js', 'base/nucleo/vendor/proj4/proj4.js']) vm.runInThisContext(fs.readFileSync(path.join(RAIZ, f), 'utf8'));
        const { GeoTIFF, proj4 } = globalThis;
        const { lerRecorte } = await import(pathToFileURL(path.join(RAIZ, 'base/nucleo/raster/cog.js')).href);
        const { lugarDoQuadro, iniciarLeitura, concluirLeitura, falharLeitura } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/layout/leitura-imagem.js')).href);

        // ortofoto de 200 m × 200 m (20 × 20 px de 10 m), SIRGAS 2000 / UTM 25S, canto em 500000 E, 9200000 N
        const W = 20, H = 20;
        const tif = await GeoTIFF.writeArrayBuffer(new Uint8Array(W * H * 3).fill(120), { width: W, height: H, SamplesPerPixel: 3, BitsPerSample: [8, 8, 8], PhotometricInterpretation: 2,
            ModelPixelScale: [10, 10, 0], ModelTiepoint: [0, 0, 0, 500000, 9200000, 0], ProjectedCSTypeGeoKey: 31985, GTModelTypeGeoKey: 1 });
        const ler = (quadro) => lerRecorte({ fonte: tif, quadro, zona: 25, sul: true, dw: 10, dh: 10, GeoTIFF, proj4 });
        const qX = { x0: 500050, y0: 9199850, x1: 500150, y1: 9199950 };   // dentro da ortofoto
        const qY = { x0: 600000, y0: 9100000, x1: 600100, y1: 9100100 };   // a ~140 km dali
        const r = await ler(qX);
        afirmar.igual([...r.rgba.slice(0, 4)], [120, 120, 120, 255], 'quadro coberto: pixel da imagem');
        let erro = null;
        try { await ler(qY); } catch (e) { erro = e; }
        afirmar.ok(erro && /não cobre/.test(erro.message) && erro.foraDaArea, 'quadro distante: a leitura falha, marcada como fora da área (' + (erro && erro.message) + ')');

        // ciclo da imagem no mapa
        const revogadas = [], revogar = (u) => revogadas.push(u);
        const im = {}, A = lugarDoQuadro(qX, 25, true), B = lugarDoQuadro(qY, 25, true);
        iniciarLeitura(im, 'k1', A, revogar);
        afirmar.ok(concluirLeitura(im, 'k1', A, 'blob:x', revogar) && im.url === 'blob:x', 'imagem lida para o quadro X');
        iniciarLeitura(im, 'k2', A, revogar);   // mesmo lugar (ex.: outra compressão): a imagem fica até a nova chegar
        afirmar.igual(im.url, 'blob:x', 'mesmo lugar: a imagem de antes continua enquanto lê');
        afirmar.ok(concluirLeitura(im, 'k2', A, 'blob:x2', revogar) && im.url === 'blob:x2' && revogadas.includes('blob:x'), 'troca e libera a de antes');
        iniciarLeitura(im, 'k3', B, revogar);   // a feição passou para o município Y
        afirmar.igual(im.url, '', 'outro lugar: a imagem do quadro X sai na hora');
        afirmar.ok(revogadas.includes('blob:x2'), 'e a URL é liberada');
        afirmar.ok(falharLeitura(im, 'k3', erro, revogar), 'a falha vale para a leitura atual');
        afirmar.ok(im.url === '' && /não cobre/.test(im.erro) && im.foraDaArea && !im.carregando, 'sem imagem, com o erro e marcada fora da área');

        // aviso da barra lateral (como o de blocos que estouram)
        const { avisoForaDaArea } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/layout/imagens.js')).href);
        const modelo = { blocos: [{ id: 'm1', tipo: 'mapa', props: { ordem: 1, nome: 'Mapa 1' } }, { id: 'm2', tipo: 'mapa', props: { ordem: 2, nome: 'Mapa 2' } }] };
        const rot = (b) => b.props.nome;
        const orto = { tipo: 'arquivo', nome: 'orto.tif', arquivo: {}, foraDaArea: true }, outra = { tipo: 'arquivo', nome: 'outra.tif', arquivo: {} };
        afirmar.igual(avisoForaDaArea(modelo, [orto, outra], rot), 'A imagem “orto.tif” não cobre a área do mapa “Mapa 1”. Use uma imagem da região ou remova-a da lista.', 'aviso de uma imagem');
        afirmar.ok(/^As imagens “orto.tif” \(Mapa 1\) e “outra.tif” \(Mapa 2\) não cobrem/.test(avisoForaDaArea(modelo, [orto, { ...outra, foraDaArea: true }], rot)), 'aviso agrupado');
        afirmar.igual(avisoForaDaArea(modelo, [outra], rot), '', 'sem imagem fora da área, sem aviso');
        // leitura vencida: outra começou depois, a vencida é descartada
        iniciarLeitura(im, 'k4', A, revogar); iniciarLeitura(im, 'k5', A, revogar);
        afirmar.ok(!concluirLeitura(im, 'k4', A, 'blob:velha', revogar) && revogadas.includes('blob:velha') && im.url === '', 'leitura vencida descartada');
        afirmar.ok(!falharLeitura(im, 'k4', 'x', revogar) && im.carregando === 'k5', 'falha vencida não apaga a leitura atual');
    }
};

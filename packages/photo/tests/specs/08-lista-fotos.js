/* Lista de fotos do card 1: cada linha mostra a posição, a seção e o número da foto no relatório e, abaixo, o caminho. */
const path = require('path');
const { pathToFileURL } = require('url');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const importar = (a) => import(pathToFileURL(path.join(RAIZ, a)).href);

module.exports = {
    nome: 'Lista de fotos: posição, seção e número no relatório; caminho abaixo',
    async run() {
        const { groupFiles, numberPhotos, rotulosDasFotos } = await importar('js/nucleo/relatorio/model.js');
        const { fileKey, textoDaLinha } = await importar('js/nucleo/fotos/order.js');
        const f = (rel) => ({ name: rel.split('/').pop(), webkitRelativePath: rel, size: 1, lastModified: 0 });
        const fotos = [f('Relatorio/Area 1/a.jpg'), f('Relatorio/Area 1/b.jpg'), f('Relatorio/Area 2/c.jpg')];
        const grupos = groupFiles(fotos, true);
        const rot = rotulosDasFotos(grupos, numberPhotos(grupos, false));
        const linha = (i, o = {}) => textoDaLinha(fotos[i], { n: i + 1, rotulo: rot.get(fileKey(fotos[i])), ...o });
        afirmar.igual(linha(0), { titulo: '1. Area 1 · Foto 01', detalhe: '/Relatorio/Area 1/a.jpg' }, 'primeira foto');
        afirmar.igual(linha(2).titulo, '3. Area 2 · Foto 03', 'numeração contínua');
        const reinicia = rotulosDasFotos(grupos, numberPhotos(grupos, true));
        afirmar.igual(textoDaLinha(fotos[2], { n: 3, rotulo: reinicia.get(fileKey(fotos[2])) }).titulo, '3. Area 2 · Foto 01', 'numeração reiniciada na seção');
        const semSecao = rotulosDasFotos(groupFiles(fotos, false), null);
        afirmar.igual(textoDaLinha(fotos[1], { n: 2, rotulo: semSecao.get(fileKey(fotos[1])) }).titulo, '2. b.jpg', 'sem seção nem numeração: o nome');
        afirmar.igual(linha(1, { oculta: true }).titulo, '2. Fora do relatório', 'foto oculta');
        const avulsa = { name: 'x.jpg', size: 1, lastModified: 0 };
        afirmar.igual(textoDaLinha(avulsa, { n: 1 }), { titulo: '1. x.jpg', detalhe: 'x.jpg' }, 'foto avulsa, antes do relatório');
    }
};

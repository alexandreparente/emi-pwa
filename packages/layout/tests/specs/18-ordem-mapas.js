const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Ordem dos mapas e lista de imagens (ESPECIFICACAO F05 regra 1a, F07 regra 1):
 *  - cada bloco mapa tem props.ordem de 1 a n, sem repetir; os modelos do catálogo cumprem a regra;
 *  - a imagem k vai para o mapa de ordem k, não para o k-ésimo bloco da lista;
 *  - no editor, trocar a ordem troca com o mapa que a tinha, mapa novo entra no fim e remover renumera. */
const importar = (rel) => import(pathToFileURL(path.join(RAIZ, rel)).href);
const mapa = (id, ordem, x = 10) => ({ id, tipo: 'mapa', x, y: 10, w: 50, h: 50, props: { nome: id, ordem } });
const modelo = (blocos) => ({ id: 't', nome: 'T', versao: 2, pagina: { tamanho: 'A3', orientacao: 'retrato' }, blocos });

module.exports = {
    nome: 'Ordem dos mapas: validação, imagens por ordem e editor',
    async run() {
        const { validateModelo, mapasEmOrdem, criarBloco } = await importar('js/nucleo/layout/model.js');
        const { imagemDoMapa, mapaDaImagem, imagensDoLayout, moverImagem } = await importar('js/nucleo/layout/imagens.js');
        const { criarEstado } = await importar('js/editores/modelos/editor-modelos-estado.js');

        // modelos do catálogo: ordem completa
        const dir = path.join(RAIZ, 'itens/modelos');
        for (const f of fs.readdirSync(dir).filter(x => /^a.*\.json$/.test(x))) {
            const m = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
            afirmar.igual(validateModelo(m).filter(p => /ordem/.test(p)), [], `${f}: ordem dos mapas`);
        }

        // validação
        const ok = (b) => validateModelo(modelo(b)).filter(p => /ordem|mapas/.test(p));
        afirmar.igual(ok([mapa('a', 2), mapa('b', 1)]), [], 'ordem 2,1 é válida');
        afirmar.ok(ok([mapa('a', 1), mapa('b', 1)]).some(p => /repetida/.test(p)), 'ordem repetida é rejeitada');
        afirmar.ok(ok([mapa('a', 1), mapa('b', 3)]).length > 0, 'ordem que pula é rejeitada');
        afirmar.ok(ok([mapa('a', undefined)]).length > 0, 'mapa sem ordem é rejeitado');
        afirmar.ok(ok(Array.from({ length: 11 }, (_, i) => mapa('m' + i, i + 1))).some(p => /no máximo 10/.test(p)), 'no máximo 10 mapas');

        // a imagem k vai para o mapa de ordem k (a posição na lista de blocos é só a sobreposição)
        const m = modelo([mapa('b', 2), mapa('a', 1), mapa('c', 3)]);
        afirmar.igual(mapasEmOrdem(m).map(b => b.id), ['a', 'b', 'c'], 'mapas em ordem');
        const im = [{ tipo: 'xyz', provider: { id: 'p1' } }, { tipo: 'xyz', provider: { id: 'p2' } }, { tipo: 'xyz', provider: { id: 'p3' } }, { tipo: 'xyz', provider: { id: 'p4' } }];
        afirmar.igual(imagemDoMapa(m, im, 'a'), im[0], 'mapa de ordem 1 recebe a 1ª imagem');
        afirmar.igual(imagemDoMapa(m, im, 'c'), im[2], 'mapa de ordem 3 recebe a 3ª imagem');
        afirmar.igual(mapaDaImagem(m, 3), null, 'a 4ª imagem fica fora de um layout de 3 mapas');
        afirmar.igual(imagensDoLayout(m, im).map(([b]) => b.id), ['a', 'b', 'c'], 'só as imagens com mapa entram no layout');
        const movida = moverImagem(im, 3, -1);
        afirmar.igual(imagemDoMapa(m, movida, 'c'), im[3], 'subir a 4ª imagem a põe no mapa 3');
        afirmar.igual(moverImagem(im, 0, -1), im, 'subir a 1ª não muda nada');

        // criação: o mapa novo é o último da ordem
        const blocos = [mapa('mapa-1', 1), mapa('mapa-2', 2)];
        afirmar.igual(criarBloco(blocos, 'mapa', { tamanho: 'A3', orientacao: 'retrato' }).props.ordem, 3, 'mapa novo entra no fim');

        // editor: trocar e remover mantêm a ordem completa
        const e = criarEstado(modelo([mapa('a', 1), mapa('b', 2), mapa('c', 3)]));
        e.propriedade('c', 'ordem', 1);
        afirmar.igual(mapasEmOrdem(e.modelo).map(b => b.id), ['c', 'b', 'a'], 'pôr o c em 1 troca com o a');
        e.propriedade('b', 'ordem', 9);
        afirmar.igual(mapasEmOrdem(e.modelo).map(b => [b.id, b.props.ordem]), [['c', 1], ['a', 2], ['b', 3]], 'ordem acima de n vai para n');
        e.remover('c');
        afirmar.igual(mapasEmOrdem(e.modelo).map(b => [b.id, b.props.ordem]), [['a', 1], ['b', 2]], 'remover renumera');
        afirmar.igual(e.problemas().filter(p => /ordem/.test(p)), [], 'modelo do editor continua válido');

        // mapa principal: o de ordem 1 (não há marca no modelo)
        const { mapaPrincipal } = await importar('js/nucleo/layout/model.js');
        const { planoGeorref } = await importar('js/nucleo/geopdf/georref.js');
        afirmar.igual(mapaPrincipal(modelo([mapa('a', 2), mapa('b', 1)])).id, 'b', 'o principal é o de ordem 1');
        afirmar.igual(mapaPrincipal(modelo([])), null, 'modelo sem mapa não tem principal');

        // editor: a Ordem é um select de 1 até o número de mapas
        const { TIPOS } = await importar('js/nucleo/blocos/tipos.js');
        const campoOrdem = TIPOS.mapa.esquema.find(c => c.k === 'ordem');
        afirmar.igual(campoOrdem.tipo, 'sel', 'Ordem é um select');
        afirmar.igual(campoOrdem.opcoes(modelo([mapa('a', 1), mapa('b', 2), mapa('c', 3)])).map(o => o[0]), [1, 2, 3], 'opções de 1 a n');

        // GeoPDF: o principal vem primeiro e é sempre georreferenciado
        const moldura = (id) => ({ id, margem: 0, mapW: 50, mapH: 50, quadro: { x0: 0, x1: 1, y0: 0, y1: 1 } });
        const mg = modelo([mapa('a', 2, 10), { ...mapa('b', 1, 70), props: { nome: 'b', ordem: 1, georref: false } }, mapa('c', 3, 130)]);
        const plano = planoGeorref(mg, { linhas: [], tabelas: [], molduras: ['a', 'b', 'c'].map(moldura), zone: 23, south: true });
        afirmar.igual(plano.mapas.map(m => m.retangulo.x), [70, 10, 130], 'principal primeiro, mesmo com georref desligado');
    }
};

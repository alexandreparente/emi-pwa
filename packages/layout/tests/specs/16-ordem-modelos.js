const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Ordem das chaves dos modelos de layout (nucleo/layout/modelo-chaves-ordem.js): os arquivos de itens/modelos/ estão na ordem padrão,
 * e o modelo do usuário é salvo na mesma ordem. Para reordenar os arquivos: `npm run ordenar`. */
module.exports = {
    nome: 'Ordem das chaves: modelos oficiais e índice de modelos na ordem padrão',
    async run() {
        const { ordenarModelo } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/layout/modelo-chaves-ordem.js')).href);
        const { ordenarIndice } = await import(pathToFileURL(path.join(RAIZ, 'base/nucleo/util/ordem-chaves.js')).href);
        const dir = path.join(RAIZ, 'itens/modelos');
        const fora = [];
        for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) {
            const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
            const ok = JSON.stringify(j) === JSON.stringify(f === 'modelos.json' ? ordenarIndice(j, 'modelos') : ordenarModelo(j));
            if (!ok) fora.push(f);
        }
        afirmar.igual(fora, [], 'arquivos fora da ordem (rode `npm run ordenar`)');

        const desordenado = { blocos: [{ props: { colunas: 2, titulo: 'L' }, h: 1, w: 2, y: 3, x: 4, tipo: 'legenda', id: 'legenda-1' }], nome: 'N', id: 'n', versao: 2 };
        const o = ordenarModelo(desordenado);
        afirmar.igual(Object.keys(o), ['id', 'nome', 'versao', 'blocos'], 'chaves do modelo');
        afirmar.igual(Object.keys(o.blocos[0]), ['id', 'tipo', 'x', 'y', 'w', 'h', 'props'], 'chaves do bloco');
        afirmar.igual(Object.keys(o.blocos[0].props), ['titulo', 'colunas'], 'props na ordem do esquema do tipo');
    }
};

const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Ordem das chaves nos JSON de configuração (nucleo/util/ordem-chaves.js): o índice de temas está na ordem padrão
 * e a função ordena sem mexer no objeto original nem na ordem das listas. Para reordenar: `npm run ordenar`. */
module.exports = {
    nome: 'Ordem das chaves: índice de temas na ordem padrão e função de ordenação',
    async run() {
        const { ordenarChaves, ordenarIndice } = await import(pathToFileURL(path.join(RAIZ, 'base/nucleo/util/ordem-chaves.js')).href);
        const arq = path.join(RAIZ, 'itens/temas/temas.json');
        if (fs.existsSync(arq)) {   // o EMIMap não tem temas
            const lido = JSON.parse(fs.readFileSync(arq, 'utf8'));
            afirmar.igual(JSON.stringify(lido), JSON.stringify(ordenarIndice(lido, 'temas')), 'itens/temas/temas.json fora da ordem (rode `npm run ordenar`)');
        }

        const bruto = { z: 1, b: { y: 1, x: 2 }, a: [3, 1, 2], c: 0 };
        const copia = JSON.stringify(bruto);
        afirmar.igual(Object.keys(ordenarChaves(bruto, ['c', 'a'])), ['c', 'a', 'b', 'z'], 'listadas na ordem dada; as outras em ordem alfabética');
        afirmar.igual(JSON.stringify(bruto), copia, 'o objeto original não muda');
        afirmar.igual(ordenarChaves(bruto, ['a']).a, [3, 1, 2], 'a ordem das listas não muda');
        afirmar.igual(Object.keys(ordenarIndice({ temas: [{ arquivo: 'a.css', nome: 'A', id: 'a' }], padrao: 'a' }, 'temas').temas[0]), ['id', 'nome', 'arquivo'], 'itens do índice: id, nome, arquivo');
    }
};

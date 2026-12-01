/* Definições e imagens ocultas. Estático: o arquivo de definições entra só pelo botão "Carregar definições salvas"
 * (abaixo do aviso do card 1, inativo sem imagens) e os botões de arquivo e pasta e o arrastar aceitam só imagens.
 * Funcional (núcleo): as fotos ocultas saem do relatório e as que o arquivo de definições não cita ficam ocultas. */
const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const ler = (a) => fs.readFileSync(path.join(RAIZ, a), 'utf8');

module.exports = {
    nome: 'Definições: carregadas só pelo botão; imagens ocultas fora do relatório',
    async run() {
        const html = ler('app.html');
        const card1 = html.slice(html.indexOf('<!-- CARD 1'), html.indexOf('<!-- CARD 2'));
        const aviso = card1.indexOf('id="sidebar-lock-note"'), botao = card1.search(/<button[^>]*id="carregar"/);
        afirmar.ok(aviso > 0 && botao > aviso, 'botão "Carregar definições salvas" no card 1, abaixo do aviso');
        afirmar.ok(/<button[^>]*disabled=""[^>]*id="carregar"/.test(card1), 'botão começa inativo');
        afirmar.ok(ler('js/ui/lock.js').includes("getElementById('carregar').disabled = locked"), 'botão liberado só com imagens');
        afirmar.ok(/<input accept="\.json[^"]*" hidden="" id="arq-def" type="file"\/>/.test(html), 'entrada escondida de .json para o botão');
        afirmar.ok(card1.includes('>Imagens (0)<') && !/>Fila\b/.test(card1), 'card 1 diz "Imagens", não "Fila"');
        const accept = (html.match(/<input accept="([^"]*)" id="files-upload"/) || [])[1] || '';
        afirmar.ok(accept && !/json/i.test(accept), 'Selecionar Arquivos aceita só imagens: ' + accept);
        const fila = ler('js/fotos/queue.js');
        afirmar.ok(!/json/i.test(fila.replace(/\/\*\*[\s\S]*?\*\//g, '')), 'a fila não trata .json');
        afirmar.ok(fila.includes("'eye-slash' : 'eye'"), 'olho para ocultar e exibir');
        const def = ler('js/ui/definicoes.js');
        afirmar.ok(def.includes("getElementById('carregar')") && def.includes("getElementById('arq-def')"), 'definições ligadas ao botão');
        afirmar.ok(!def.includes('settings-files'), 'definições não chegam pelo upload de fotos');
        afirmar.ok(ler('js/report/render.js').includes('fotosVisiveis(state.batchFiles, state.ocultas)'), 'relatório só com as fotos exibidas');

        const { fileKey, fotosVisiveis, fotosForaDe } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/fotos/order.js')).href);
        const f = (n) => ({ name: n, size: 1, lastModified: 0 });
        const fotos = [f('a.jpg'), f('b.jpg'), f('c.jpg')];
        afirmar.igual(fotosVisiveis(fotos, new Set([fileKey(fotos[1])])).map(x => x.name), ['a.jpg', 'c.jpg'], 'oculta sai do relatório');
        afirmar.igual(fotosForaDe(fotos, [fileKey(fotos[2]), fileKey(fotos[0])]), [fileKey(fotos[1])], 'fora do arquivo = oculta');
    }
};

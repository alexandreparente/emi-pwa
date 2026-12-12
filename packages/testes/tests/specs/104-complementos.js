const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Complementos (Configurações > Geral): o pacote .zip tem itens_addons/<nome>/, uma pasta por complemento, na estrutura de itens/.
 * nucleo/util/complementos-pacote.js lê (só .json válido, .svg seguro e .css dentro de uma pasta de catálogo, sem `..`); o sw.js soma as
 * listas aos itens do aplicativo com nucleo/util/somar-json.js (nada é substituído) e lê o mesmo cache que persistencia/complementos-instalados.js grava. Roda no Node. */
const imp = (rel) => import(pathToFileURL(path.join(RAIZ, rel)).href);

/** ZIP sem compressão (método 0) com os arquivos dados: { nome: texto } */
function zip(arquivos) {
    const locais = [], centrais = [];
    let pos = 0;
    for (const [nome, texto] of Object.entries(arquivos)) {
        const n = Buffer.from(nome), d = Buffer.from(texto);
        const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(d.length, 22); l.writeUInt16LE(n.length, 26);
        const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(pos, 42);
        locais.push(l, n, d); centrais.push(c, n);
        pos += 30 + n.length + d.length;
    }
    const dir = Buffer.concat(centrais), fim = Buffer.alloc(22);
    fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(Object.keys(arquivos).length, 8); fim.writeUInt16LE(Object.keys(arquivos).length, 10);
    fim.writeUInt32LE(dir.length, 12); fim.writeUInt32LE(pos, 16);
    const b = Buffer.concat([...locais, dir, fim]);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>';

module.exports = {
    nome: 'Complementos: itens_addons/<nome>/ no .zip, só catálogos válidos, listas somadas às do aplicativo',
    async run() {
        const { lerComplementos, caminhoComplemento } = await imp('base/nucleo/util/complementos-pacote.js');
        const r = await lerComplementos(zip({
            'itens_addons/EMI-PB/logotipos/logotipos.json': '{"logotipos":[{"id":"a","nome":"A","arquivo":"a.svg"}]}',
            'itens_addons/EMI-PB/logotipos/a.svg': SVG,
            'itens_addons/EMI-PB/logotipos/LEIAME.txt': 'texto',
            'itens_addons/EMI-PB/logotipos/ruim.json': '{ não é json',
            'itens_addons/EMI-PB/solto.json': '{}',
            'itens_addons/TESTE/temas/x.css': '.rpage[data-theme="x"]{--rp-cor:#000}',
            'itens_addons/TESTE/logotipos/ativo.svg': SVG.replace('<circle', '<script>alert(1)</script><circle'),
            'itens/logotipos/logotipos.json': '{}',
            '__MACOSX/itens_addons/EMI-PB/._a.svg': 'x',
        }));
        afirmar.igual(r.complementos.map(c => [c.nome, c.arquivos.map(a => a.caminho).sort()]),
            [['EMI-PB', ['logotipos/a.svg', 'logotipos/logotipos.json']], ['TESTE', ['temas/x.css']]], 'um complemento por pasta de itens_addons/');
        afirmar.igual(r.complementos[0].arquivos.find(a => a.caminho.endsWith('.svg')).tipo, 'image/svg+xml', 'tipo do SVG');
        afirmar.igual(r.ignorados.length, 5, 'LEIAME, JSON inválido, arquivo fora de pasta de catálogo, SVG com script e itens/ são ignorados; __MACOSX nem conta');
        afirmar.igual(caminhoComplemento('itens_addons/X/logotipos/../../app.html'), null, 'caminho com .. é recusado');
        afirmar.igual(caminhoComplemento('EMI-PB/logotipos/a.svg'), null, 'fora de itens_addons/ é recusado');
        const envolto = await lerComplementos(zip({ 'EMI-PB/itens_addons/EMI-PB/logotipos/a.svg': SVG, 'EMI-PB/itens_addons/EMI-PB/timbres/timbres.json': '{"timbres":[]}' }));
        afirmar.igual(envolto.complementos.map(c => [c.nome, c.arquivos.length]), [['EMI-PB', 2]], 'pasta em volta de itens_addons/ (compactar no gerenciador de arquivos) é tirada');
        let erro = null;
        try { await lerComplementos(zip({ 'logotipos/logotipos.json': '{}' })); } catch (e) { erro = e.message; }
        afirmar.ok(erro && /itens_addons/.test(erro), 'pacote sem itens_addons/ dá erro');

        const { somarJson } = await imp('base/nucleo/util/somar-json.js');
        afirmar.igual(somarJson({ padrao: 'a', logotipos: [1], equivalencias: { x: 1 } }, [{ padrao: 'b', logotipos: [2], equivalencias: { x: 9, y: 2 }, novo: 3 }, { logotipos: [3] }]),
            { padrao: 'a', logotipos: [1, 2, 3], equivalencias: { x: 1, y: 2 }, novo: 3 }, 'listas somadas; o do aplicativo vale em chave repetida');
        afirmar.igual(somarJson(null, [{ modelos: [1] }, { modelos: [2] }]), { modelos: [1, 2] }, 'arquivo que o aplicativo não tem: os dos complementos somados');

        const { CACHE_COMPLEMENTOS } = await imp('base/plataforma/persistencia/complementos-instalados.js');
        const sw = fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8');
        afirmar.ok(sw.includes("'" + CACHE_COMPLEMENTOS + "'"), 'sw.js lê o mesmo cache de complementos que persistencia/complementos-instalados.js grava');
        afirmar.ok(/import \{ somarJson \} from '\.\/base\/nucleo\/util\/somar-json\.js'/.test(sw), 'sw.js soma as listas com somar-json.js');
    }
};

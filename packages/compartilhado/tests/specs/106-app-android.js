/* App Android (packages/android): o código do app é o mesmo do site; a ponte nativa fica isolada.
 *   - só arquivos chamados android.js citam window.EMINativo (a ponte do MainActivity.kt): o resto do código não sabe do APK;
 *   - o __nativo.js do APK não faz parte do app montado (é posto pelo app Android na página). */
const fs = require('fs'), path = require('path');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');

function listar(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const p = path.join(dir, e.name);
        return e.isDirectory() ? (['vendor', 'tests'].includes(e.name) && dir === RAIZ ? [] : listar(p)) : [p];
    });
}

module.exports = {
    nome: 'App Android: a ponte nativa (EMINativo) só aparece em android.js',
    async run() {
        const arquivos = listar(RAIZ).filter(p => /\.(js|html)$/.test(p));
        const citam = arquivos.filter(p => path.basename(p) !== 'android.js' && /EMINativo/.test(fs.readFileSync(p, 'utf8')))
            .map(p => path.relative(RAIZ, p));
        afirmar.igual(citam, [], 'EMINativo fora de android.js');
        afirmar.igual(arquivos.filter(p => path.basename(p) === '__nativo.js').map(p => path.relative(RAIZ, p)), [], '__nativo.js fora do app montado');
    }
};

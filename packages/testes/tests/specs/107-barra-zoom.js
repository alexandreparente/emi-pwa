/* Barra de zoom (viewer.css): em app.html, os botões de zoom e o Ajustar ficam juntos numa só barra, com o contorno dos
 * cards (.barra-flutuante), e o CSS comum dá a essa barra o fundo, a sombra, os cantos e a margem interna dos tokens
 * --ui-barra-*. Aumentar, o nível e Diminuir, nessa ordem, formam um só botão segmentado (.zoom-grupo). */
const fs = require('fs'), path = require('path');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const ler = (a) => fs.readFileSync(path.join(RAIZ, a), 'utf8');

module.exports = {
    nome: 'Barra de zoom: zoom e Ajustar numa barra com o contorno dos cards',
    async run() {
        const html = ler('app.html');
        const barras = [...html.matchAll(/<div class="([^"]*\bviewport-toolbar\b[^"]*)">([\s\S]*?)\n<\/div>/g)];
        const zoom = barras.filter(([, , corpo]) => />Ajustar</.test(corpo));
        afirmar.igual(zoom.length, 1, 'uma barra de zoom com o Ajustar em app.html');
        const [, classes, corpo] = zoom[0];
        afirmar.ok(/\bbarra-flutuante\b/.test(classes), 'a barra de zoom tem o contorno dos cards (.barra-flutuante): ' + classes);
        afirmar.igual((corpo.match(/class="toolbar-btn"/g) || []).length >= 3, true, 'diminuir, aumentar e Ajustar dentro da mesma barra');
        const grupo = (corpo.match(/<div [^>]*class="zoom-grupo"[^>]*>(.*?)<\/div>/) || [])[1] || '';
        const partes = [...grupo.matchAll(/title="(Aumentar|Diminuir)|class="(toolbar-zoom)"/gi)].map(m => (m[1] || m[2]).toLowerCase());
        afirmar.igual(partes, ['aumentar', 'toolbar-zoom', 'diminuir'], 'botão segmentado + | nível | − (.zoom-grupo)');
        const tokens = ler('base/interface/css/tokens.css').replace(/\/\*[\s\S]*?\*\//g, '');
        afirmar.ok(/--ui-barra-raio:\s*var\(--ui-flutuante-raio\)/.test(tokens), 'barras com os cantos dos botões (--ui-barra-raio = --ui-flutuante-raio)');
        const css = ler('base/interface/css/viewer.css').replace(/\/\*[\s\S]*?\*\//g, '');
        const regra = (css.match(/\.barra-flutuante\s*\{([^}]*)\}/) || [])[1] || '';
        for (const p of ['padding: var(--ui-barra-padding)', 'background: var(--ui-barra-fundo)', 'border-radius: var(--ui-barra-raio)', 'box-shadow: var(--ui-barra-sombra)'])
            afirmar.ok(regra.includes(p), '.barra-flutuante (viewer.css): ' + p);
    }
};

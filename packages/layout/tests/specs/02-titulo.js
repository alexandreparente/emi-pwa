const { abrir, esperarRender, escolher, afirmar } = require('../lib');
const fs = require('fs'), path = require('path');

module.exports = {
    nome: 'Título: campo único (1ª linha = título, demais = subtítulos) e paddings do tema',
    async run(ctx) {
        // modelos não têm mais `textos.subtitulo`
        const dir = path.resolve(__dirname, '../../itens/modelos');
        for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) {
            const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
            afirmar.ok(!('subtitulo' in (j.textos || {})), `${f} ainda tem textos.subtitulo`);
        }
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        afirmar.ok(await page.evaluate(() => !document.getElementById('subtitulo')), 'campo #subtitulo ainda existe');
        afirmar.igual(await page.evaluate(() => document.getElementById('titulo').tagName), 'TEXTAREA', 'tipo do campo título');
        await escolher(page, 'tema', 'sei-padrao');
        await page.fill('#titulo', 'Meu Título\n\nSub 1\nSub 2');
        await esperarRender(page);
        const r = await page.evaluate(() => [...document.querySelector('#report-pages .rpage').querySelectorAll('.ttl h1, .ttl h2')].map(h => ({ t: h.tagName, txt: h.textContent, pt: parseFloat(getComputedStyle(h).paddingTop), mt: parseFloat(getComputedStyle(h).marginTop) })));
        afirmar.igual(r.map(x => x.t + ':' + x.txt), ['H1:Meu Título', 'H2:Sub 1', 'H2:Sub 2'], 'linhas do título (linha em branco ignorada)');
        r.forEach(x => { afirmar.perto(x.pt, 0.8 * 96 / 25.4, 0.1, `padding vertical de ${x.t}`); afirmar.perto(x.mt, 0, 0.01, `margem superior de ${x.t}`); });
        afirmar.semErros(erros);
        await page.close();
    }
};

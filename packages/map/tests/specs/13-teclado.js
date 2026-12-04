/* Teclado virtual (Chromium): a meta viewport pede interactive-widget=resizes-content (Android encolhe a página); com a área
 * visível menor (VisualViewport simulado, como no iPhone com o teclado aberto), a célula em foco da tabela de atributos rola
 * para dentro dela; campo já visível não mexe na rolagem (no computador, sem efeito). */
const fs = require('fs');
const path = require('path');
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const PONTOS = { type: 'FeatureCollection', features: Array.from({ length: 40 }, (_, i) => ({ type: 'Feature', properties: { name: 'P' + (i + 1) },
    geometry: { type: 'Point', coordinates: [-47.9 + i * 0.001, -15.8] } })) };

module.exports = {
    nome: 'Teclado virtual: resizes-content na viewport e campo em foco rolado para a área visível',
    async run(ctx) {
        const html = fs.readFileSync(path.join(__dirname, '..', '..', 'app.html'), 'utf8');
        afirmar.ok(/<meta name="viewport" content="[^"]*interactive-widget=resizes-content/.test(html), 'meta viewport com interactive-widget=resizes-content');

        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        await page.setInputFiles('#camadas-arquivo', { name: 'pontos.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(PONTOS)) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await page.click('.camada-item:nth-child(1) .queue-item-name');
        await page.click('#tabela-abrir');
        await page.click('#tabela-editar');
        await page.waitForSelector('#tabela-corpo .tabela-campo');

        // computador: focar uma célula visível não rola nada
        const rolagem = () => page.evaluate(() => [document.getElementById('tabela-quadro').scrollTop, scrollY]);
        const antes = await rolagem();
        await page.focus('#tabela-corpo .tabela-linha:nth-child(1) .tabela-campo');
        await page.waitForTimeout(450);
        afirmar.igual(await rolagem(), antes, 'campo visível: sem rolagem');

        // "teclado aberto": a área visível termina um pouco abaixo do topo da tabela
        const base = await page.evaluate(() => {
            const base = Math.round(document.getElementById('tabela-quadro').getBoundingClientRect().top + 90);
            const vv = new EventTarget();
            Object.assign(vv, { offsetTop: 0, height: base, width: innerWidth });
            Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
            return base;
        });
        await page.focus('#tabela-corpo .tabela-linha:nth-child(12) .tabela-campo');
        await page.waitForTimeout(450);
        const r = await page.evaluate(() => { const b = document.activeElement.getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; });
        afirmar.ok(r.top >= 0 && r.bottom <= base, `célula em foco acima do teclado: ${JSON.stringify(r)}, área visível até ${base}`);
        afirmar.semErros(erros);
        await page.close();
    }
};

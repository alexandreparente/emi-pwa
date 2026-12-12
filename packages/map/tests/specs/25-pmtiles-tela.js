/* PMTiles como mapa base (Chromium): em Configurações > Mapa base, o Tipo troca o endereço XYZ pelo arquivo; o PMTiles de
 * imagem é conferido, guardado no aparelho, entra na lista e em uso (crédito dos metadados), com os ladrilhos do arquivo
 * no mapa (vermelho e azul no zoom 10, verde no 9, ampliado acima do 10); volta ao recarregar; um só em uso (o OSM volta
 * a valer ao tocar nele); o vetorial é recusado; excluir apaga o arquivo guardado. */
const path = require('path');
const { afirmar, escolher } = require('../lib');
const { abrirMapa } = require('./01-carga');

const FIX = path.join(__dirname, '..', 'fixtures');
/** Centro [lat, lon] do ladrilho z/x/y */
const centro = (x, y, z) => { const n = 2 ** z, t = Math.PI * (1 - 2 * (y + 0.5) / n); return [180 / Math.PI * Math.atan(Math.sinh(t)), (x + 0.5) / n * 360 - 180]; };

/** Cor do mapa base no centro do mapa, depois de ir a [lat, lon] e zoom */
async function corEm(page, [lat, lon], zoom) {
    await page.evaluate(([lat, lon, zoom]) => window.__mapaTeste.setView([lat, lon], zoom, { animate: false }), [lat, lon, zoom]);
    await page.waitForTimeout(700);
    return page.evaluate(() => {
        const m = document.getElementById('mapa').getBoundingClientRect(), x = m.x + m.width / 2, y = m.y + m.height / 2;
        const img = [...document.querySelectorAll('.leaflet-tile-pane img.leaflet-tile-loaded')].find(i => { const r = i.getBoundingClientRect(); return x >= r.left && x < r.right && y >= r.top && y < r.bottom; });
        if (!img) return null;
        const c = document.createElement('canvas'); c.width = c.height = 1;
        c.getContext('2d').drawImage(img, 128, 128, 1, 1, 0, 0, 1, 1);
        const [r, g, b] = c.getContext('2d').getImageData(0, 0, 1, 1).data;
        return r > 200 ? 'vermelho' : b > 200 ? 'azul' : g > 150 ? 'verde' : `${r},${g},${b}`;
    });
}

module.exports = {
    nome: 'PMTiles como mapa base: cadastro pelo Tipo, guardado, em uso com os ladrilhos do arquivo, volta ao recarregar; vetorial recusado; excluir',
    async run(ctx) {
        const gancho = (p) => p.addInitScript(() => {
            // o Leaflet faz window.L = …: o gancho entra no mesmo instante, antes de o aplicativo criar o mapa
            let l;
            Object.defineProperty(window, 'L', { configurable: true, get: () => l, set: (v) => { l = v; if (v && v.Map) v.Map.addInitHook(function () { window.__mapaTeste = this; }); } });
        });
        const { page, erros } = await abrirMapa(ctx, 1400, 850, { antes: gancho });
        await page.route(/tile\.openstreetmap\.org/, r => r.abort());   // o OSM não entra na conta das cores
        const lista = () => page.evaluate(() => [...document.querySelectorAll('#settings-mapabase-list .queue-item')].map(i => i.querySelector('.queue-item-name').textContent + (i.classList.contains('active') ? '*' : '')));
        const msg = () => page.innerText('#settings-mapabase-msg');

        await page.click('#settings-btn');
        await page.click('#settings-tab-mapabase');
        afirmar.ok(await page.isVisible('#settings-mapabase-url') && await page.isHidden('#settings-mapabase-arquivo-campo') && await page.isHidden('label[for="settings-mapabase-arquivo"]'), 'Servidor XYZ: endereço, sem arquivo');
        await escolher(page, 'settings-mapabase-tipo', 'pmtiles');
        afirmar.ok(await page.isHidden('#settings-mapabase-url-campo') && await page.isVisible('#settings-mapabase-arquivo-campo') && await page.isVisible('label[for="settings-mapabase-arquivo"]'), 'Arquivo PMTiles: escolher arquivo, sem endereço');

        // vetorial: recusado, nada cadastrado
        await page.setInputFiles('#settings-mapabase-arquivo', path.join(FIX, 'vetorial.pmtiles'));
        await page.click('#settings-mapabase-add');
        await page.waitForFunction(() => /vetorial/.test(document.getElementById('settings-mapabase-msg').innerText));
        afirmar.igual(await lista(), ['OpenStreetMap*'], 'vetorial recusado: ' + await msg());

        // imagem: o nome sai do arquivo; conferido, guardado, em uso, crédito dos metadados
        await page.setInputFiles('#settings-mapabase-arquivo', path.join(FIX, 'mapa.pmtiles'));
        afirmar.igual([await page.inputValue('#settings-mapabase-arquivo-nome'), await page.inputValue('#settings-mapabase-nome')], ['mapa.pmtiles', 'mapa'], 'arquivo escolhido e nome sugerido');
        await page.fill('#settings-mapabase-nome', 'Ortofoto');
        await page.click('#settings-mapabase-add');
        await page.waitForFunction(() => /em uso/.test(document.getElementById('settings-mapabase-msg').innerText));
        afirmar.igual(await lista(), ['OpenStreetMap', 'Ortofoto*'], 'na lista, em uso');
        const prefs = await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.preferencias.mapasBase);
        afirmar.ok(prefs.length === 1 && prefs[0].tipo === 'pmtiles' && prefs[0].arquivo === 'mapa.pmtiles' && prefs[0].credito === '© Teste PMTiles', 'preferência: ' + JSON.stringify(prefs));
        await page.click('#settings-close');

        const red = centro(375, 557, 10), azul = centro(376, 558, 10);
        afirmar.igual(await corEm(page, red, 10), 'vermelho', 'zoom 10: 10/375/557 vermelho');
        afirmar.igual(await corEm(page, azul, 10), 'azul', 'zoom 10: 10/376/558 azul');
        afirmar.igual(await corEm(page, red, 9), 'verde', 'zoom 9: o ladrilho do zoom 9');
        afirmar.igual(await corEm(page, azul, 14), 'azul', 'zoom 14: o do zoom 10, ampliado');
        afirmar.ok(/Teste PMTiles/.test(await page.innerText('.leaflet-control-attribution')), 'crédito no rodapé do mapa');

        // recarregar: o arquivo guardado abre de novo
        await page.reload();
        await page.waitForSelector('.leaflet-container');
        await page.waitForFunction(() => !!window.__mapaTeste);
        await page.waitForTimeout(500);
        afirmar.igual(await corEm(page, red, 10), 'vermelho', 'depois de recarregar, o PMTiles continua em uso');

        // um só em uso: tocar no OpenStreetMap troca; excluir o PMTiles apaga o arquivo guardado
        await page.click('#settings-btn');
        await page.click('#settings-tab-mapabase');
        await page.click('#settings-mapabase-list .queue-item:first-child');
        afirmar.igual(await lista(), ['OpenStreetMap*', 'Ortofoto'], 'só um em uso');
        afirmar.ok(await page.evaluate(() => !document.querySelector('.leaflet-tile-pane img[src^="blob:"]')), 'o PMTiles sai do mapa');
        await page.click('#settings-mapabase-list .queue-item:nth-child(2) .queue-item-remove');
        await page.click('.pergunta-dialog[open] .br-button.primary');
        await page.waitForFunction(() => document.querySelectorAll('#settings-mapabase-list .queue-item').length === 1);
        const guardado = await page.evaluate(async (id) => !!(await (await import('./js/persistencia/arquivos.js')).lerArquivo('mapabase-' + id)), prefs[0].id);
        afirmar.ok(!guardado, 'excluído: o arquivo sai do aparelho');
        afirmar.semErros(erros);
        await page.close();
    },
};

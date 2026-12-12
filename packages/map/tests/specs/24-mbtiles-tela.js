/* MBTiles e arrastar e soltar (Chromium): soltar arquivos sobre Carregar camadas carrega como pelo botão (o botão destaca
 * enquanto o arquivo passa por cima; solto fora dele, o navegador não abre o arquivo no lugar do aplicativo); o MBTiles de
 * imagem vira camada de imagem "MBTiles", enquadrada, com os ladrilhos do arquivo no painel dela (vermelho em cima, azul
 * embaixo, no zoom 10; o do zoom 9 abaixo dele; ampliado acima do 10), e volta ao recarregar; o vetorial é recusado com aviso. */
const fs = require('fs');
const path = require('path');
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const FIX = path.join(__dirname, '..', 'fixtures');

/** Arrasta arquivos (nome → bytes em base64) até o seletor e solta; devolve se o alvo destacou durante o arrasto */
const soltar = (page, seletor, arquivos) => page.evaluate(({ seletor, arquivos }) => {
    const dt = new DataTransfer();
    arquivos.forEach(([nome, b64]) => dt.items.add(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], nome)));
    const alvo = document.querySelector(seletor);
    const ev = (tipo) => { const e = new DragEvent(tipo, { bubbles: true, cancelable: true, dataTransfer: dt }); alvo.dispatchEvent(e); return e; };
    ev('dragenter');
    const sobre = ev('dragover');
    const destacou = document.querySelector('.card-camadas .drop-btn').classList.contains('arrastando');
    const solto = ev('drop');
    return { destacou, aceitou: sobre.defaultPrevented && solto.defaultPrevented, depois: document.querySelector('.card-camadas .drop-btn').classList.contains('arrastando') };
}, { seletor, arquivos });
const b64 = (nome) => fs.readFileSync(path.join(FIX, nome)).toString('base64');

/** Cor (vermelho, azul, verde) do ladrilho do MBTiles no centro do mapa */
const corNoCentro = (page) => page.evaluate(() => {
    const m = document.getElementById('mapa').getBoundingClientRect(), x = m.x + m.width / 2, y = m.y + m.height / 2;
    const img = [...document.querySelectorAll('[class*="leaflet-camada-"] img.leaflet-tile-loaded')].find(i => { const r = i.getBoundingClientRect(); return x >= r.left && x < r.right && y >= r.top && y < r.bottom; });
    if (!img) return null;
    const c = document.createElement('canvas'); c.width = c.height = 1;
    c.getContext('2d').drawImage(img, 128, 128, 1, 1, 0, 0, 1, 1);
    const [r, g, b] = c.getContext('2d').getImageData(0, 0, 1, 1).data;
    return r > 200 ? 'vermelho' : b > 200 ? 'azul' : g > 150 ? 'verde' : `${r},${g},${b}`;
});

module.exports = {
    nome: 'MBTiles e arrastar e soltar: camada de imagem dos ladrilhos do arquivo, por zoom, volta ao recarregar; vetorial recusado',
    async run(ctx) {
        // o mapa do Leaflet fica em window.__mapaTeste (gancho posto antes de o aplicativo criá-lo), para ir a um ponto e zoom
        const { page, erros } = await abrirMapa(ctx, 1400, 850, { antes: (p) => p.addInitScript(() => {
            const t = setInterval(() => { if (window.L && window.L.Map) { clearInterval(t); window.L.Map.addInitHook(function () { window.__mapaTeste = this; }); } }, 1);
        }) });
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);
        const camadas = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas.map(c => ({ nome: c.nome, tipo: c.tipo, formato: c.imagem && c.imagem.formato })));

        // solto fora do botão: nada é carregado e o aplicativo continua na página
        const fora = await soltar(page, '#mapa', [['ladrilhos.mbtiles', b64('ladrilhos.mbtiles')]]);
        await page.waitForTimeout(300);
        afirmar.ok(fora.aceitou && !fora.destacou && (await camadas()).length === 0 && page.url().endsWith('/app.html'), 'solto fora do botão: o navegador não abre o arquivo e nada é carregado');

        // vetorial: recusado, sem camada
        let r = await soltar(page, '.card-camadas .drop-btn', [['vetorial.mbtiles', b64('vetorial.mbtiles')]]);
        afirmar.ok(r.destacou && r.aceitou && !r.depois, 'o botão destaca durante o arrasto e aceita o arquivo: ' + JSON.stringify(r));
        await page.waitForFunction(() => /vetorial/.test(document.getElementById('toast').innerText));
        afirmar.igual((await camadas()).length, 0, 'MBTiles vetorial: aviso e nenhuma camada (' + await toast() + ')');

        // MBTiles de imagem e um GeoJSON, soltos juntos
        const gj = Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { nome: 'P' }, geometry: { type: 'Point', coordinates: [-47.8, -15.9] } }] })).toString('base64');
        await soltar(page, '.card-camadas .drop-btn span', [['ladrilhos.mbtiles', b64('ladrilhos.mbtiles')], ['ponto.geojson', gj]]);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        const cs = await camadas();
        afirmar.ok(cs.some(c => c.nome === 'ladrilhos' && c.tipo === 'imagem' && c.formato === 'mbtiles') && cs.some(c => c.nome === 'ponto'), 'camada de imagem e camada vetorial: ' + JSON.stringify(cs));
        afirmar.ok(/MBTiles/.test(await page.innerText('.camada-item:has-text("ladrilhos")')), 'detalhe "MBTiles" na lista');

        // enquadrar: a área do MBTiles
        await page.click('.camada-item:has-text("ladrilhos") [title="Enquadrar"]');
        await page.waitForTimeout(800);
        const nivel = async () => Number(await page.innerText('#mapa-nivel'));
        afirmar.ok(await nivel() >= 9, 'enquadrado na área do MBTiles: nível ' + await nivel());
        // centro do ladrilho vermelho (z10, x 375, y 557) e do azul (y 558), pelo zoom do Leaflet
        const centro = (x, y, zz) => { const n = 2 ** zz, lon = (x + 0.5) / n * 360 - 180, t = Math.PI * (1 - 2 * (y + 0.5) / n); return [180 / Math.PI * Math.atan(Math.sinh(t)), lon]; };
        const ver = async (lat, lon, zoom) => {
            await page.evaluate(([lat, lon, zoom]) => window.__mapaTeste.setView([lat, lon], zoom, { animate: false }), [lat, lon, zoom]);
            await page.waitForTimeout(600);
            return corNoCentro(page);
        };
        afirmar.ok(await page.evaluate(() => !!window.__mapaTeste), 'mapa acessível ao teste');
        afirmar.igual(await ver(...centro(375, 557, 10), 10), 'vermelho', 'zoom 10: linha de cima vermelha');
        afirmar.igual(await ver(...centro(376, 558, 10), 10), 'azul', 'zoom 10: linha de baixo azul');
        afirmar.igual(await ver(...centro(375, 557, 10), 9), 'verde', 'zoom 9: o ladrilho do zoom 9');
        afirmar.igual(await ver(...centro(376, 558, 10), 13), 'azul', 'zoom 13: o do zoom 10, ampliado');

        // recarregar: a camada volta (arquivo guardado no navegador)
        await page.reload();
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        afirmar.igual(await ver(...centro(375, 557, 10), 10), 'vermelho', 'depois de recarregar, os ladrilhos voltam');
        afirmar.semErros(erros);
        await page.close();
    },
};

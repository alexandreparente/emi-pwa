/* Dicas (Chromium e Node): no primeiro uso do aplicativo neste navegador (sem preferência gravada) as dicas das ferramentas
 * aparecem nessa sessão e a preferência já fica gravada desligada; na segunda abertura (mesmo navegador) não aparecem, mas
 * os avisos que não são dica (Editando…) continuam; marcar Configurações > Geral > Habilitar dicas as religa, e a escolha
 * vale nas aberturas seguintes. No Node: sanearPreferencias deixa `dicas` null quando nunca gravado. */
const { afirmar, modulo } = require('../lib');

const quad = (x0, x1, y0, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
const GLEBAS = { name: 'glebas.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { name: 'Gleba' }, geometry: { type: 'MultiPolygon', coordinates: [quad(-47.90, -47.896, -15.80, -15.796), quad(-47.894, -47.890, -15.80, -15.796)] } }] })) };

module.exports = {
    nome: 'Dicas: ligadas só no primeiro uso, desligadas na segunda abertura, religadas por Habilitar dicas',
    async run(ctx) {
        const { sanearPreferencias } = await modulo('js/persistencia/preferencias.js');
        afirmar.igual([sanearPreferencias({}).dicas, sanearPreferencias({ dicas: true }).dicas, sanearPreferencias({ dicas: 'sim' }).dicas], [null, true, null], 'dicas: null quando nunca gravado');

        const contexto = await ctx.browser.newContext({ viewport: { width: 1440, height: 900 } });   // um navegador: o IndexedDB fica entre as aberturas
        const erros = [];
        async function abrir() {
            const page = await contexto.newPage();
            page.on('pageerror', e => erros.push(e.message));
            await page.goto(ctx.url + '/app.html');
            await page.waitForSelector('.leaflet-container');
            await page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0);
            await page.waitForTimeout(300);
            return page;
        }
        const guardada = (page) => page.evaluate(async () => {
            const { armazenamento } = await import('./js/persistencia/armazenamento.js');
            return ((await armazenamento().get('emimap.preferencias'))['emimap.preferencias'] || {}).dicas;
        });
        /** Carrega a camada, edita, seleciona o multipolígono e escolhe Separar; devolve os avisos que saíram (o toast muda a cada um) */
        async function usarSeparar(page) {
            await page.evaluate(() => {
                window.avisos = [];
                new MutationObserver(() => { const t = document.getElementById('toast').innerText.trim(); if (t) window.avisos.push(t); })
                    .observe(document.getElementById('toast'), { childList: true, subtree: true, characterData: true });
            });
            await page.setInputFiles('#camadas-arquivo', GLEBAS);
            await page.waitForFunction(() => document.querySelectorAll('.camada-item').length >= 1);
            await page.click('#mapa-ajustar'); await page.waitForTimeout(500);
            await page.click('#ferr-editar'); await page.waitForSelector('.camada-em-edicao');
            await page.click('#ferr-selecionar');
            const r = await page.evaluate(() => { const b = document.querySelector('.leaflet-desenho-multi-pane path').getBoundingClientRect(); return [b.x + b.width / 8, b.y + b.height / 2]; });
            await page.mouse.click(r[0], r[1]); await page.waitForTimeout(300);
            await page.click('#ferr-separar'); await page.waitForTimeout(300);
            const avisos = await page.evaluate(() => window.avisos.join(' | '));
            await page.click('#ferr-selecionar');
            await page.click('#ferr-editar');
            await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
            return avisos;
        }

        // primeira abertura: dicas nesta sessão; a preferência já está gravada desligada; a caixa mostra o gravado
        let page = await abrir();
        afirmar.igual(await guardada(page), false, 'primeira abertura: a preferência é gravada desligada ao abrir');
        afirmar.ok(!(await page.isChecked('#pref-dicas')), 'a caixa Habilitar dicas mostra o valor gravado (desmarcada)');
        let avisos = await usarSeparar(page);
        afirmar.ok(/Toque na parte a separar/.test(avisos), 'primeira abertura: a dica do Separar aparece: ' + avisos);
        await page.close();

        // segunda abertura: sem dicas, com os outros avisos
        page = await abrir();
        avisos = await usarSeparar(page);
        afirmar.ok(/Editando "glebas/.test(avisos) && !/Toque na parte a separar/.test(avisos), 'segunda abertura: sem a dica, com o aviso de edição: ' + avisos);

        // Habilitar dicas: religa na hora e nas aberturas seguintes
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('label[for="pref-dicas"]');
        await page.click('#settings-close');
        await page.waitForTimeout(200);
        afirmar.igual(await guardada(page), true, 'marcada, a preferência fica gravada ligada');
        avisos = await usarSeparar(page);
        afirmar.ok(/Toque na parte a separar/.test(avisos), 'com Habilitar dicas, a dica volta: ' + avisos);
        await page.close();
        page = await abrir();
        afirmar.ok(await page.isChecked('#pref-dicas'), 'terceira abertura: a caixa continua marcada');
        avisos = await usarSeparar(page);
        afirmar.ok(/Toque na parte a separar/.test(avisos), 'terceira abertura: a dica continua: ' + avisos);
        await contexto.close();
        afirmar.semErros(erros);
    }
};

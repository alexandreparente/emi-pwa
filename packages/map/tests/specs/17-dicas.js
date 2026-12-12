/* Dicas (Chromium e Node): desligadas por padrão, inclusive na primeira abertura do aplicativo neste navegador: nem a
 * orientação das ferramentas (toast tipo 'dica') nem o nome dos botões (tooltip.js) aparecem, mas os avisos que não são dica
 * (Editando…) continuam e a dica do switch do GPS (data-dica-sempre) também; marcar Configurações > Geral > Habilitar dicas
 * as liga na hora e nas aberturas seguintes. Ligadas, a dica de botão aparece com o mouse, some no clique e não volta sobre
 * o botão clicado, e nunca aparece no toque (375×740). No Node: sanearPreferencias deixa `dicas` falso quando nunca gravado. */
const { afirmar, modulo, ligarSelecionar } = require('../lib');

const quad = (x0, x1, y0, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
const GLEBAS = { name: 'glebas.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { name: 'Gleba' }, geometry: { type: 'MultiPolygon', coordinates: [quad(-47.90, -47.896, -15.80, -15.796), quad(-47.894, -47.890, -15.80, -15.796)] } }] })) };

module.exports = {
    nome: 'Dicas: desligadas por padrão (toasts e nome dos botões), ligadas por Habilitar dicas; nunca no toque',
    async run(ctx) {
        const { sanearPreferencias } = await modulo('js/persistencia/preferencias.js');
        afirmar.igual([sanearPreferencias({}).dicas, sanearPreferencias({ dicas: true }).dicas, sanearPreferencias({ dicas: 'sim' }).dicas], [false, true, false], 'dicas: falso quando nunca gravado');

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
            const { armazenamento } = await import('./base/plataforma/persistencia/armazenamento.js');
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
            await ligarSelecionar(page);
            const r = await page.evaluate(() => { const b = document.querySelector('.leaflet-desenho-multi-pane path').getBoundingClientRect(); return [b.x + b.width / 8, b.y + b.height / 2]; });
            await page.mouse.click(r[0], r[1]); await page.waitForTimeout(300);
            await page.click('#ferr-separar'); await page.waitForTimeout(300);
            const avisos = await page.evaluate(() => window.avisos.join(' | '));
            await page.click('#ferr-selecionar');
            await page.click('#ferr-editar');
            await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
            return avisos;
        }

        const tooltip = (page) => page.evaluate(() => { const d = document.querySelector('.dica-tooltip'); return d && !d.hidden ? d.textContent : ''; });
        /** Mouse sobre o botão (espera a dica), depois clique nele; devolve [dica sobre, dica depois do clique] */
        async function passarEClicar(page, sel) {
            await page.mouse.move(0, 0);
            await page.hover(sel); await page.waitForTimeout(600);
            const sobre = await tooltip(page);
            await page.click(sel); await page.waitForTimeout(600);
            const depois = await tooltip(page);
            await page.keyboard.press('Escape'); await page.mouse.move(0, 0); await page.waitForTimeout(100);
            return [sobre, depois];
        }

        // primeira abertura: dicas desligadas (sem a regra de primeiro uso)
        let page = await abrir();
        afirmar.ok(!(await page.isChecked('#pref-dicas')), 'primeira abertura: Habilitar dicas desmarcada');
        let avisos = await usarSeparar(page);
        afirmar.ok(/Editando "glebas/.test(avisos) && !/Toque na parte a separar/.test(avisos), 'primeira abertura: sem a dica, com o aviso de edição: ' + avisos);
        afirmar.igual(await passarEClicar(page, '#mapa-ajustar'), ['', ''], 'desligadas: sem a dica do nome do botão');
        await page.hover('.gps-chave'); await page.waitForTimeout(600);
        afirmar.ok(/GPS desligado/.test(await tooltip(page)), 'a dica do GPS (dados) sai mesmo desligadas');
        await page.mouse.move(0, 0);
        await page.close();

        // segunda abertura: continua sem dicas
        page = await abrir();
        avisos = await usarSeparar(page);
        afirmar.ok(!/Toque na parte a separar/.test(avisos), 'segunda abertura: sem a dica: ' + avisos);

        // Habilitar dicas: liga na hora e nas aberturas seguintes
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('label[for="pref-dicas"]');
        await page.click('#settings-close');
        await page.waitForTimeout(200);
        afirmar.igual(await guardada(page), true, 'marcada, a preferência fica gravada ligada');
        avisos = await usarSeparar(page);
        afirmar.ok(/Toque na parte a separar/.test(avisos), 'com Habilitar dicas, a dica volta: ' + avisos);
        const [sobre, depois] = await passarEClicar(page, '#mapa-ajustar');
        afirmar.ok(/Enquadrar/.test(sobre) && depois === '', `ligadas: a dica do botão aparece com o mouse e some no clique ("${sobre}" / "${depois}")`);
        await page.close();
        page = await abrir();
        afirmar.ok(await page.isChecked('#pref-dicas'), 'terceira abertura: a caixa continua marcada');
        avisos = await usarSeparar(page);
        afirmar.ok(/Toque na parte a separar/.test(avisos), 'terceira abertura: a dica continua: ' + avisos);
        await page.close();

        // toque (375×740), com as dicas ligadas: tocar nos botões nunca mostra a dica de nome
        const toque = await ctx.browser.newContext({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
        page = await toque.newPage();
        page.on('pageerror', e => erros.push(e.message));
        await page.goto(ctx.url + '/app.html');
        await page.waitForSelector('.leaflet-container');
        await page.evaluate(async () => {
            const { armazenamento } = await import('./base/plataforma/persistencia/armazenamento.js');
            const a = armazenamento(), p = (await a.get('emimap.preferencias'))['emimap.preferencias'] || {};
            await a.set({ 'emimap.preferencias': { ...p, dicas: true } });
        });
        await page.reload(); await page.waitForSelector('.leaflet-container'); await page.waitForTimeout(300);
        for (const sel of ['#mapa-ajustar', '#mapa-mais', '#ferr-selecionar']) {
            await page.dispatchEvent(sel, 'pointerover', { pointerType: 'touch', bubbles: true });
            await page.tap(sel); await page.waitForTimeout(600);
            afirmar.igual(await tooltip(page), '', 'toque: sem a dica de nome em ' + sel);
        }
        await toque.close();
        await contexto.close();
        afirmar.semErros(erros);
    }
};

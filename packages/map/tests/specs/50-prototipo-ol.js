/* Protótipo com OpenLayers (Chromium, tela de 360 × 740 com toque de verdade, pelo protocolo do navegador): seleciona o multipolígono
 * inteiro com um toque; move um vértice de uma parte sem mudar a outra; insere vértice pelo ponto do meio; arrastar o mapa sobre uma
 * borda não muda a feição; tira vértice e recusa deixar menos de 3; o vértice arrastado adere ao do vizinho (coordenada idêntica); a
 * mudança que cruza as bordas é desfeita; desenha polígono, com vértice recusado no cruzamento; acrescenta parte (vira multipolígono) e
 * recusa a que se sobrepõe; desfazer e refazer; abre GeoJSON. */
const { afirmar } = require('../lib');

module.exports = {
    nome: 'Protótipo OpenLayers: edição de polígono e multipolígono por toque em tela pequena',
    async run(ctx) {
        const contexto = await ctx.browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
        const page = await contexto.newPage(), erros = [];
        page.on('pageerror', e => erros.push(e.message));
        await page.route(/tile\.openstreetmap/, r => r.abort());
        await page.goto(ctx.url + '/prototipo-ol.html');
        await page.waitForSelector('html[data-pronto="sim"]');
        const cdp = await contexto.newCDPSession(page);
        const quadro = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const px = (lonlat) => page.evaluate(async ([lon, lat]) => {
            const { mapa } = await import('./js/prototipo-ol/prototipo.js'), R = 6378137, r = document.getElementById('mapa').getBoundingClientRect();
            mapa.renderSync();
            const [x, y] = mapa.getPixelFromCoordinate([lon * Math.PI / 180 * R, R * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))]);
            return [x + r.x, y + r.y];
        }, lonlat);
        const dedo = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
        const tocarPx = async (p) => { await dedo('touchStart', p); await dedo('touchEnd'); await quadro(); };
        const tocar = async (c) => tocarPx(await px(c));
        const arrastarPx = async (a, b) => {
            await dedo('touchStart', a);
            for (let i = 1; i <= 8; i++) { await dedo('touchMove', [a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8]); await quadro(); }
            await dedo('touchEnd'); await quadro();
        };
        const arrastar = async (a, b) => arrastarPx(await px(a), await px(b));
        const centrar = async (c, zoom) => {
            const [x, y] = await px(c);
            await page.evaluate(async ([x, y, zoom]) => {
                const { mapa } = await import('./js/prototipo-ol/prototipo.js'), r = document.getElementById('mapa').getBoundingClientRect(), v = mapa.getView();
                v.setCenter(mapa.getCoordinateFromPixel([x - r.x, y - r.y]));
                v.setZoom(zoom);
            }, [x, y, zoom]);
        };
        const lista = () => page.evaluate(async () => (await import('./js/prototipo-ol/prototipo.js')).lista());
        const geom = async (i) => (await lista())[i].geometry;
        const toast = () => page.evaluate(() => document.querySelector('#toast .message-body').textContent);
        const situacao = () => page.textContent('#ol-situacao');
        const PARTE_B = [-47.8925, -15.793];

        // multipolígono: um toque numa parte seleciona a feição inteira
        const inicio = await lista();
        await tocar(PARTE_B);
        afirmar.ok(/Gleba em duas partes · 2 partes · 8 vértices/.test(await situacao()), 'multipolígono selecionado inteiro: ' + await situacao());
        await arrastar([-47.892, -15.795], [-47.8915, -15.7955]);
        let g = await geom(3);
        afirmar.ok(g.type === 'MultiPolygon' && g.coordinates[1][0][1][0] > -47.8918 && g.coordinates[1][0][1][1] < -15.7952, 'vértice movido: ' + JSON.stringify(g.coordinates[1]));
        afirmar.igual(g.coordinates[0], inicio[3].geometry.coordinates[0], 'a outra parte não muda');
        await page.tap('#ol-desfazer');
        afirmar.igual(await lista(), inicio, 'Desfazer volta tudo');
        await page.tap('#ol-refazer');
        afirmar.igual(await geom(3), g, 'Refazer repõe');
        await page.tap('#ol-desfazer');

        // ponto do meio insere; arrastar o mapa sobre a borda, longe das alças, só move o mapa
        await arrastar([-47.892, -15.793], [-47.8914, -15.793]);
        afirmar.igual((await geom(3)).coordinates[1][0].length, 6, 'vértice inserido pelo ponto do meio');
        await page.tap('#ol-desfazer');
        await page.tap('#ol-enquadrar');
        await centrar([-47.892, -15.793], 17.5);
        const borda = await px([-47.892, -15.794]);
        await arrastarPx(borda, [borda[0] - 60, borda[1]]);
        const depois = await px([-47.892, -15.794]);
        afirmar.igual(await lista(), inicio, 'arrastar sobre a borda não insere vértice');
        afirmar.ok(Math.abs(depois[0] - borda[0]) > 30, 'o mapa se move');
        await page.tap('#ol-enquadrar');

        // tirar vértice
        await page.tap('#ol-vertice');
        await tocar([-47.892, -15.791]);
        afirmar.igual((await geom(3)).coordinates[1][0].length, 4, 'vértice tirado da parte tocada');
        await tocar([-47.892, -15.795]);
        afirmar.igual((await geom(3)).coordinates[1][0].length, 4, 'com 3 vértices, não tira mais');
        afirmar.ok(/Vértice mantido/.test(await toast()), 'aviso: ' + await toast());
        await page.tap('#ol-desfazer');
        await page.tap('[data-ferramenta="selecionar"]');

        // aderência: vértice do Lote 2 solto perto do canto da Gleba fica com a coordenada idêntica
        await tocar([-47.894, -15.798]);
        const alvo = await px([-47.893, -15.795]);
        await arrastarPx(await px([-47.892, -15.796]), [alvo[0] + 9, alvo[1] + 7]);
        g = await geom(1);
        afirmar.ok(g.coordinates[0].some(c => c[0] === -47.893 && c[1] === -15.795), 'aderiu ao vértice vizinho: ' + JSON.stringify(g));
        await page.tap('#ol-desfazer');

        // borda cruzada: a mudança é desfeita
        await arrastar([-47.892, -15.796], [-47.8945, -15.802]);
        afirmar.igual(await lista(), inicio, 'mudança que cruza as bordas desfeita');
        afirmar.ok(/Mudança desfeita/.test(await toast()), 'aviso: ' + await toast());

        // desenhar: o vértice que cruza é recusado; fecha no primeiro vértice
        await page.tap('#ol-aderencia');
        await centrar([-47.8955, -15.8025], 16);
        await page.tap('[data-ferramenta="poligono"]');
        for (const c of [[-47.899, -15.8035], [-47.896, -15.8035], [-47.896, -15.8015]]) await tocar(c);
        await tocar([-47.8975, -15.8045]);
        afirmar.ok(/Vértice recusado/.test(await toast()), 'aviso: ' + await toast());
        afirmar.ok(/3 vértices/.test(await situacao()), 'o vértice recusado sai do traçado: ' + await situacao());
        await tocar([-47.899, -15.8015]);
        await tocar([-47.899, -15.8035]);
        let l = await lista();
        afirmar.igual([l.length, l[4].geometry.type, l[4].geometry.coordinates[0].length], [5, 'Polygon', 5], 'polígono desenhado');

        // nova parte: vira multipolígono; a sobreposta é recusada
        await quadro();
        const parte = async (pts) => { await page.tap('#ol-parte'); for (const c of pts) await tocar(c); await page.tap('#ol-concluir'); await page.waitForTimeout(50); };
        await parte([[-47.8945, -15.8035], [-47.892, -15.8035], [-47.892, -15.8015]]);
        g = await geom(4);
        afirmar.igual([g.type, g.coordinates.length], ['MultiPolygon', 2], 'parte acrescentada');
        await parte([[-47.898, -15.803], [-47.893, -15.803], [-47.893, -15.802]]);
        afirmar.igual(await geom(4), g, 'parte sobreposta recusada');
        afirmar.ok(/Parte recusada/.test(await toast()), 'aviso: ' + await toast());

        // arquivo do usuário
        await page.setInputFiles('#ol-arquivo', { name: 'um.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [inicio[3]] })) });
        await page.waitForFunction(() => /1 feição/.test(document.getElementById('ol-situacao').textContent));
        afirmar.igual((await geom(0)).coordinates, inicio[3].geometry.coordinates, 'arquivo aberto sem mudar a geometria');
        afirmar.semErros(erros);
        await contexto.close();
    }
};

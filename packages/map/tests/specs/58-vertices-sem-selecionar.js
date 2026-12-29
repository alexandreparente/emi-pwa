/* Mover e inserir vértices em qualquer feição da camada em edição, sem a selecionar (Chromium), igual com o mouse e com o toque: só a
 * feição tocada muda, também na divisa comum (a selecionada tem prioridade); a seleção continua como estava; tocar sem arrastar não
 * insere vértice; de longe, arrastar o mapa não pega vértices. */
const { afirmar, mapaPronto } = require('../lib');

const lote = (nome, x) => ({ type: 'Feature', properties: { nome }, geometry: { type: 'Polygon', coordinates: [[[x, -15.8], [x + 0.004, -15.8], [x + 0.004, -15.796], [x, -15.796], [x, -15.8]]] } });
const camada = (...features) => JSON.stringify({ type: 'FeatureCollection', features });
const POLIGONOS = camada(lote('A', -47.9), lote('B', -47.896));   // divisa comum em -47.896
const PONTOS = camada(...[[-47.9, 'P'], [-47.894, 'Q']].map(([x, nome]) => ({ type: 'Feature', properties: { nome }, geometry: { type: 'Point', coordinates: [x, -15.798] } })));

module.exports = {
    nome: 'Vértices de qualquer feição em edição, sem selecionar: mover, inserir, divisa comum, de longe; mouse e toque',
    async run(ctx) {
        for (const toque of [false, true]) {
            const modo = toque ? 'toque: ' : 'mouse: ';
            const contexto = await ctx.browser.newContext({ viewport: toque ? { width: 390, height: 800 } : { width: 1400, height: 850 }, hasTouch: toque, isMobile: toque, serviceWorkers: 'block' });
            const page = await contexto.newPage(), erros = [];
            page.on('pageerror', e => erros.push(e.message));
            await page.route(/tile\.openstreetmap/, r => r.abort());
            await page.goto(ctx.url + '/app.html');
            await mapaPronto(page);
            const cdp = await contexto.newCDPSession(page);
            const quadro = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
            const px = (x, y) => page.evaluate(([a, b]) => window.__mapaTeste.tela(a, b), [x, y]);
            const dedo = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
            const baixar = async (p) => { if (toque) return dedo('touchStart', p); await page.mouse.move(...p); await quadro(); await page.mouse.down(); };
            const mover = (p) => (toque ? dedo('touchMove', p) : page.mouse.move(...p));
            const soltar = () => (toque ? dedo('touchEnd') : page.mouse.up());
            const tocar = async (x, y) => { await baixar(await px(x, y)); await soltar(); await page.waitForTimeout(350); };
            const arrastar = async (x, y, dx, dy) => {
                const a = await px(x, y);
                await baixar(a);
                for (let i = 1; i <= 6; i++) { await mover([a[0] + dx * i / 6, a[1] + dy * i / 6]); await quadro(); }
                await soltar(); await page.waitForTimeout(350);
            };
            const estado = () => page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js');
                return { geo: Object.fromEntries(state.rascunho.map(f => [f.properties.nome, JSON.stringify(f.geometry.coordinates)])), atual: state.feicaoAtual ? state.rascunho.find(f => f.id === state.feicaoAtual.chave)?.properties.nome : null }; });
            const editar = async (nome, dados, zoom) => {
                await page.setInputFiles('#camadas-arquivo', { name: nome + '.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(dados) });
                await page.waitForFunction((n) => [...document.querySelectorAll('.camada-item[data-camada]')].some(e => e.textContent.includes(n)), nome, { timeout: 8000 });
                await page.evaluate(async ([n, z]) => { const { bus, state, definirFerramenta } = await import('./js/nucleo/aplicativo-estado.js');
                    bus.emit('pedir-edicao', state.camadas.find(c => c.nome === n).id); await new Promise(r => setTimeout(r, 200)); definirFerramenta('selecionar'); window.__mapaTeste.setView([-15.798, -47.896], z); }, [nome, zoom]);
                await quadro();
            };
            const desfazer = () => page.evaluate(() => document.getElementById('ferr-desfazer').click());
            const longe = () => page.evaluate(() => window.__mapaTeste.getCenter());

            await editar('lotes', POLIGONOS, 15);
            await page.evaluate(() => { const c = document.getElementById('des-aderencia'); if (c.checked) c.click(); });
            const inicio = (await estado()).geo;

            // mover um vértice de A, sem seleção
            await arrastar(-47.9, -15.8, -15, 25);
            let e = await estado();
            afirmar.ok(e.geo.A !== inicio.A && e.geo.B === inicio.B && JSON.parse(e.geo.A)[0].length === 5 && !e.atual, modo + 'vértice de A movido, sem selecionar: ' + JSON.stringify(e));
            await desfazer();
            afirmar.igual((await estado()).geo, inicio, modo + 'um só passo de desfazer');

            // inserir pelo ponto do meio
            await arrastar(-47.898, -15.8, 0, 30);
            e = await estado();
            afirmar.ok(JSON.parse(e.geo.A)[0].length === 6 && e.geo.B === inicio.B && !e.atual, modo + 'vértice inserido em A: ' + JSON.stringify(e));
            await desfazer();

            // tocar no ponto do meio ou num vértice, sem arrastar, não muda nada
            for (const p of [[-47.898, -15.7999], [-47.8999, -15.7999]]) {
                await tocar(...p);
                e = await estado();
                afirmar.ok(JSON.stringify(e.geo) === JSON.stringify(inicio) && e.atual === 'A', modo + 'tocar sem arrastar só seleciona: ' + JSON.stringify(e));
                await tocar(-47.898, -15.802);
                afirmar.ok(!(await estado()).atual, modo + 'tocar fora tira a seleção');
            }

            // divisa comum: só uma muda; a selecionada tem prioridade, e mexer em outra não muda a seleção
            await arrastar(-47.896, -15.8, 10, 30);
            e = await estado();
            afirmar.ok((e.geo.A !== inicio.A) !== (e.geo.B !== inicio.B), modo + 'na divisa, só uma feição muda');
            await desfazer();
            for (const [nome, x] of [['A', -47.898], ['B', -47.894]]) {
                await tocar(x, -15.798);
                await arrastar(-47.896, -15.8, 10, 30);
                e = await estado();
                afirmar.ok(e.atual === nome && Object.keys(inicio).every(n => (e.geo[n] !== inicio[n]) === (n === nome)), `${modo}na divisa, muda a selecionada (${nome}): ` + JSON.stringify(e));
                await desfazer();
            }
            await tocar(-47.898, -15.798);
            await arrastar(-47.892, -15.796, 15, -25);
            e = await estado();
            afirmar.ok(e.geo.B !== inicio.B && e.geo.A === inicio.A && e.atual === 'A', modo + 'mover um vértice de B não tira a seleção de A: ' + JSON.stringify(e));
            await desfazer();
            await tocar(-47.898, -15.802);

            // de longe, arrastar sobre a feição move o mapa
            await page.evaluate(() => window.__mapaTeste.setView([-15.798, -47.896], 12));
            await quadro();
            const antes = await longe();
            await arrastar(-47.9, -15.8, 60, 40);
            afirmar.ok(JSON.stringify((await estado()).geo) === JSON.stringify(inicio) && JSON.stringify(await longe()) !== JSON.stringify(antes), modo + 'de longe, o arrasto move o mapa, não o vértice');

            // pontos: movem-se sem selecionar
            await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).bus.emit('encerrar-edicao'));
            await editar('pontos', PONTOS, 15);
            const pontos = (await estado()).geo;
            await arrastar(-47.9, -15.798, 20, 30);
            e = await estado();
            afirmar.ok(e.geo.P !== pontos.P && e.geo.Q === pontos.Q && !e.atual, modo + 'ponto movido sem selecionar: ' + JSON.stringify(e));
            afirmar.igual(erros, [], modo + 'sem erros na página');
            await contexto.close();
        }
    },
};

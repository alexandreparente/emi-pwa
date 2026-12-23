/* Aderência à posição do GPS (Chromium, GPS simulado; Configurações > Desenho, desligada por padrão): ligada, o ponto
 * traçado e o vértice arrastado perto da marca caem na coordenada da leitura; não atrai com a opção desligada, com o GPS
 * desligado, com a leitura antiga ou com precisão pior que 15 m; entre a marca e um vértice, vale o mais próximo. */
const { afirmar, ligarSelecionar } = require('../lib');

const GPS = { latitude: -15.8, longitude: -47.9 };
// quadrado de ~270 m com o vértice de baixo à esquerda a leste da posição
const X0 = -47.8985, Y0 = -15.8, L = 0.0025;
const quadrado = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { nome: 'Q' }, geometry: { type: 'Polygon', coordinates: [[[X0, Y0], [X0 + L, Y0], [X0 + L, Y0 + L], [X0, Y0 + L], [X0, Y0]]] } }] };

module.exports = {
    nome: 'Aderência à posição do GPS: opção, GPS desligado, leitura antiga ou imprecisa, vértice mais próximo, arrastar vértice',
    async run(ctx) {
        const contexto = await ctx.browser.newContext({ viewport: { width: 1400, height: 850 }, permissions: ['geolocation'], geolocation: { ...GPS, accuracy: 5 }, serviceWorkers: 'block' });
        const page = await contexto.newPage();
        const erros = [];
        page.on('pageerror', e => erros.push(e.message));
        await page.addInitScript(() => {
            let l;
            Object.defineProperty(window, 'L', { configurable: true, get: () => l, set: (v) => { l = v; if (v && v.Map) v.Map.addInitHook(function () { window.__mapaTeste = this; }); } });
            const agora = Date.now;
            window.__adianta = 0;
            Date.now = () => agora() + window.__adianta;
        });
        await page.route(/tile\.openstreetmap\.org/, r => r.abort());
        await page.goto(ctx.url + '/app.html');
        await page.waitForSelector('.leaflet-container');
        const tela = (lon, lat) => page.evaluate(([x, y]) => { const m = window.__mapaTeste, p = m.latLngToContainerPoint([y, x]), r = m.getContainer().getBoundingClientRect(); return [r.x + p.x, r.y + p.y]; }, [lon, lat]);
        const rascunho = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.rascunho.map(f => f.geometry));
        const igual = (p, q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;
        const opcao = async () => {
            await page.click('#settings-btn');
            await page.waitForSelector('#settings-dialog[open]');
            await page.click('#settings-tab-desenho');
            await page.click('label[for="des-aderencia-gps"]');
            await page.click('#settings-close');
        };
        const carregar = async (nome, fc, n) => {
            await page.setInputFiles('#camadas-arquivo', { name: nome + '.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(fc)) });
            await page.waitForFunction((k) => document.querySelectorAll('.camada-item[data-camada]').length === k, n);
        };

        // camada de pontos em edição, com o GPS ligado
        await carregar('pontos', { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { nome: 'P' }, geometry: { type: 'Point', coordinates: [-47.8985, -15.7985] } }] }, 1);
        await page.click('#mapa-posicao');
        await page.waitForFunction(() => document.querySelector('.leaflet-gps-pane .marca-gps') && window.__mapaTeste.getZoom() >= 17);
        await page.click('.camada-item[data-camada] .queue-item-name');
        await page.click('#ferr-editar');
        await page.waitForSelector('.camada-em-edicao');
        await page.click('#ferr-ponto');
        const marca = await tela(GPS.longitude, GPS.latitude);
        /** Traça um ponto a (dx, dy) px da marca e devolve a coordenada dele */
        const tracar = async (dx = 12, dy = 8) => {
            const n = (await rascunho()).length;
            await page.mouse.move(marca[0] + dx, marca[1] + dy, { steps: 3 });
            await page.mouse.click(marca[0] + dx, marca[1] + dy);
            await page.waitForTimeout(250);
            const r = await rascunho();
            afirmar.igual(r.length, n + 1, 'ponto traçado');
            const c = r[r.length - 1].coordinates;
            await page.keyboard.press('Control+z');
            await page.waitForTimeout(150);
            return c;
        };
        const POS = [GPS.longitude, GPS.latitude];
        afirmar.ok(!igual(await tracar(), POS), 'desligada por padrão: o ponto fica onde foi tocado');
        await opcao();
        afirmar.ok(igual(await tracar(), POS), 'ligada: o ponto cai na posição do GPS');
        afirmar.ok(!igual(await tracar(60, 0), POS), 'além da distância de toque (40 px), não adere');

        await page.evaluate(() => { window.__adianta = 31000; });
        afirmar.ok(!igual(await tracar(), POS), 'leitura de mais de 30 s não atrai');
        await page.evaluate(() => { window.__adianta = 0; });
        afirmar.ok(igual(await tracar(), POS), 'leitura recente volta a atrair');

        const ler = async (accuracy) => { await contexto.setGeolocation({ ...GPS, accuracy }); await page.waitForTimeout(700); };
        await ler(20);
        afirmar.ok(!igual(await tracar(), POS), 'precisão de 20 m não atrai');
        await ler(5);
        afirmar.ok(igual(await tracar(), POS), 'precisão de 5 m volta a atrair');

        // com o GPS desligado, a última posição não atrai
        await page.click('label[for="gps-switch"]');
        afirmar.ok(!igual(await tracar(), POS), 'GPS desligado não atrai');
        await page.click('label[for="gps-switch"]');
        await page.waitForSelector('.leaflet-gps-pane .marca-gps');
        afirmar.ok(igual(await tracar(), POS), 'GPS ligado de novo volta a atrair');

        // um ponto da camada a 30 px da marca: entre os dois, vale o mais próximo do toque
        const vizinho = [marca[0] + 30, marca[1] - 45];
        await page.mouse.click(...vizinho);
        await page.waitForTimeout(250);
        const v = (await rascunho()).at(-1).coordinates;
        afirmar.ok(!igual(v, POS), 'ponto vizinho, fora do alcance da marca');
        afirmar.ok(igual(await tracar(22, -30), v), 'mais perto do ponto vizinho: adere a ele');
        afirmar.ok(igual(await tracar(8, -12), POS), 'mais perto da marca: adere à posição');
        await page.click('#ferr-salvar');
        await page.click('#ferr-editar');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));

        // arrastar o vértice de um polígono até perto da marca
        await carregar('quadrado', quadrado, 2);
        await page.click('.camada-item:has-text("quadrado") .queue-item-name');
        await page.click('.camada-item:has-text("quadrado") [title="Enquadrar"]');
        await page.waitForTimeout(600);
        await page.evaluate(() => { window.__mapaTeste.setView([-15.799, -47.8985], 17, { animate: false }); });
        await page.waitForTimeout(300);
        await page.click('#ferr-editar');
        await page.waitForSelector('.camada-em-edicao');
        await ligarSelecionar(page);
        await page.mouse.click(...await tela(X0 + L / 3, Y0 + L / 3));
        await page.waitForTimeout(250);
        const alvo = await tela(...POS);
        await page.mouse.move(...await tela(X0, Y0), { steps: 3 });
        await page.mouse.down();
        await page.mouse.move(alvo[0] + 10, alvo[1] + 6, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(300);
        const anel = (await rascunho())[0].coordinates[0];
        afirmar.ok(igual(anel[0], POS) && igual(anel[anel.length - 1], POS), 'o vértice arrastado cai na posição do GPS: ' + JSON.stringify(anel[0]));
        afirmar.igual(erros, [], 'sem erros no console');
        await contexto.close();
    },
};

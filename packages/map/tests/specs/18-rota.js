/* Rota sem internet (protótipo): textos e regras (nucleo/rota.js) e, no Chromium, o painel Rota com a rede de Mônaco
 * (tests/fixtures/monaco.efrb: dados © colaboradores do OpenStreetMap, ODbL; compilada pelo roadgraph-router 0.3.0, MIT,
 * test-fixtures/historical do repositório dele): carregar a rede, perfis, origem pelo GPS e por toque, destino por toque,
 * distância e tempo, troca de perfil, inverter, criar camada; depois, sem internet, recarregar e calcular de novo com a rede
 * guardada no navegador. */
const path = require('path');
const { afirmar, modulo, RAIZ } = require('../lib');

const A = { lat: 43.7384, lng: 7.4246 }, B = { lat: 43.7325, lng: 7.4189 };   // o exemplo do roadgraph-router: 1210 m de carro

async function regras() {
    const r = await modulo('js/nucleo/rota.js');
    afirmar.igual([r.textoDistancia(850.4), r.textoDistancia(12430), r.textoDistancia(152000)], ['850 m', '12,4 km', '152 km'], 'distância');
    afirmar.igual([r.textoDuracao(20), r.textoDuracao(1110), r.textoDuracao(3900)], ['1 min', '19 min', '1 h 05 min'], 'tempo');
    afirmar.igual(r.perfisDasRedes([{ id: 'v', perfis: ['car', 'truck'] }, { id: 'p', perfis: ['bicycle', 'pedestrian', 'car'] }]).map(o => `${o.nome}:${o.rede}`),
        ['A pé:p', 'Bicicleta:p', 'Carro:v', 'Caminhão:v'], 'perfis das redes, a pé primeiro, o carro da primeira rede');
    const c = r.coberturaDe([{ bounds: { minLat: 1, minLng: 2, maxLat: 3, maxLng: 4 } }, { bounds: { minLat: 0, minLng: 3, maxLat: 2, maxLng: 6 } }]);
    afirmar.igual(c, { minLat: 0, minLng: 2, maxLat: 3, maxLng: 6 }, 'cobertura de dois pedaços');
    afirmar.ok(r.dentro(c, { lat: 1, lng: 5 }) && !r.dentro(c, { lat: 4, lng: 5 }) && !r.dentro(null, { lat: 1, lng: 5 }), 'dentro e fora da cobertura');
    afirmar.ok(/longe de qualquer via/.test(r.mensagemErro('ORIGIN_NOT_ON_GRAPH')) && /\(xyz\)/.test(r.mensagemErro('', 'xyz')), 'mensagens de erro');
    const f = r.feicaoDaRota({ distanceMeters: 1210.2, durationSeconds: 111, geometry: { type: 'LineString', coordinates: [[7.4, 43.7], [7.41, 43.71]] } }, 'car');
    afirmar.igual([f.geometry.type, f.properties.nome, f.properties.distancia_m, f.properties.tempo_min], ['LineString', 'Rota (carro)', 1210, 2], 'feição da rota');
}

module.exports = {
    nome: 'Rota sem internet: rede .efrb guardada, perfis, GPS e toque, distância e tempo, camada e cálculo offline',
    async run(ctx) {
        await regras();

        const contexto = await ctx.browser.newContext({ viewport: { width: 1800, height: 1000 }, geolocation: { latitude: A.lat, longitude: A.lng, accuracy: 5 }, permissions: ['geolocation'] });
        const page = await contexto.newPage();
        const erros = [];
        page.on('pageerror', e => erros.push(e.message));
        page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_NAME|ERR_INTERNET|Failed to load resource/.test(m.text())) erros.push(m.text()); });
        const abrir = async () => {
            await page.goto(ctx.url + '/app.html');
            await page.waitForSelector('.leaflet-container');
            await page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0);
        };
        await abrir();
        const resumo = () => page.textContent('#rota-resumo');
        const esperarResumo = async (antes) => {
            await page.waitForFunction((a) => { const t = document.getElementById('rota-resumo').textContent; return t && t !== a; }, antes, { timeout: 15000 });
            return resumo();
        };

        // painel e rede
        afirmar.ok(await page.isHidden('#rota'), 'painel fechado ao abrir');
        await page.click('#ferr-rota');
        afirmar.ok(await page.isVisible('#rota') && await page.getAttribute('#ferr-rota', 'aria-pressed') === 'true', 'Rota abre o painel');
        afirmar.ok(await page.isDisabled('#rota-origem-mapa') && await page.isVisible('#rota-redes-vazio'), 'sem rede: pontos inativos e aviso');
        await page.setInputFiles('#rota-arquivo', path.join(RAIZ, 'tests/fixtures/monaco.efrb'));
        await page.waitForSelector('.rota-rede-detalhe:has-text("Carro, Caminhão")', { timeout: 15000 });
        afirmar.igual(await page.$$eval('.rota-perfil', bs => bs.map(b => `${b.textContent}:${b.getAttribute('aria-pressed')}`)), ['Carro:true', 'Caminhão:false'], 'perfis da rede, carro escolhido');
        afirmar.ok(await page.evaluate(() => [...document.querySelectorAll('.leaflet-container path')].some(p => p.getAttribute('stroke-dasharray') === '6 6')), 'área da rede tracejada');

        // A e B na tela: uma camada com a linha A–B dá a posição deles (cantos do traço), e Ajustar enquadra
        await page.evaluate(async ([a, b]) => {
            const { bus } = await import('./js/nucleo/estado.js');
            bus.emit('criar-camada', { nome: 'Teste', tipo: 'linha', feicao: { type: 'Feature', geometry: { type: 'LineString', coordinates: [[a.lng, a.lat], [b.lng, b.lat]] }, properties: { nome: 'AB' } } });
        }, [A, B]);
        const posicoes = async () => {
            await page.evaluate(async () => { const { bus } = await import('./js/nucleo/estado.js'); bus.emit('ajustar'); });
            await page.waitForTimeout(600);
            return page.evaluate(async () => {
                const { state } = await import('./js/nucleo/estado.js');
                const cor = state.camadas.find(c => c.nome === 'Teste').cor.toLowerCase();
                const r = [...document.querySelectorAll('.leaflet-container path')].find(p => (p.getAttribute('stroke') || '').toLowerCase() === cor).getBoundingClientRect();
                const a = { x: r.right, y: r.top }, b = { x: r.left, y: r.bottom };
                const livre = (p) => document.elementFromPoint(p.x, p.y)?.closest('.leaflet-container') && !document.elementFromPoint(p.x, p.y).closest('.rota, .caixa-ferramentas');
                return { a, b, livres: livre(a) && livre(b) };
            });
        };
        let pontos = await posicoes();
        afirmar.ok(pontos.livres, 'A e B à vista, fora do painel');

        // origem pelo GPS (posição do contexto = A), destino por toque
        await page.click('#rota-origem-gps');
        await page.waitForFunction(() => /Minha posição/.test(document.getElementById('rota-origem-texto').textContent), null, { timeout: 10000 });
        afirmar.ok(await page.getAttribute('#rota-destino-mapa', 'aria-pressed') === 'true', 'depois da origem, marca o destino');
        await page.mouse.click(pontos.b.x, pontos.b.y);
        const carro = await esperarResumo('');
        afirmar.ok(/^1,2 km · \d+ min \(carro\)$/.test(carro), 'distância e tempo de carro: ' + carro);
        afirmar.ok(await page.$('.rota-linha') && (await page.$$('.rota-marca')).length === 2, 'rota e marcas A e B no mapa');

        // perfil, inverter, origem por toque
        await page.click('.rota-perfil[data-perfil="truck"]');
        const caminhao = await esperarResumo(carro);
        afirmar.ok(/\(caminhão\)$/.test(caminhao), 'recalcula com o caminhão: ' + caminhao);
        await page.click('#rota-inverter');
        await page.waitForFunction(() => document.getElementById('rota-origem-texto').textContent.startsWith('43,73'), null, { timeout: 5000 });
        await page.waitForSelector('#rota-resultado:not([hidden])');
        await page.click('#rota-limpar');
        afirmar.ok(await page.isHidden('#rota-resultado') && (await page.textContent('#rota-origem-texto')) === 'não marcado', 'Limpar tira tudo');
        await page.click('.rota-perfil[data-perfil="car"]');
        await page.click('#rota-origem-mapa');
        await page.mouse.click(pontos.a.x, pontos.a.y);
        await page.waitForTimeout(150);
        await page.mouse.click(pontos.b.x, pontos.b.y);
        const tocado = await esperarResumo('');
        afirmar.ok(/km · \d+ min \(carro\)$/.test(tocado), 'origem e destino por toque: ' + tocado);

        // criar camada
        await page.click('#rota-camada');
        const camada = await page.evaluate(async () => {
            const { state } = await import('./js/nucleo/estado.js');
            const c = state.camadas.find(x => x.nome === 'Rotas');
            return c && { tipo: c.tipo, n: c.feicoes.length, campos: c.campos.map(k => k.nome), dist: c.feicoes[0].properties.distancia_m };
        });
        afirmar.ok(camada && camada.tipo === 'linha' && camada.n === 1 && camada.campos.join() === 'distancia_m,tempo_min' && camada.dist > 900 && camada.dist < 1600, 'camada Rotas: ' + JSON.stringify(camada));

        // sem internet: recarrega (o service worker serve o app e o motor; a rede vem do IndexedDB) e calcula de novo
        await page.reload();
        await page.waitForSelector('.leaflet-container');
        await page.waitForTimeout(1500);   // o service worker assume a página e guarda os arquivos do motor
        await contexto.setOffline(true);
        await abrir();
        await page.click('#ferr-rota');
        await page.waitForSelector('.rota-rede-detalhe:has-text("Carro, Caminhão")', { timeout: 15000 });
        pontos = await posicoes();
        await page.click('#rota-origem-mapa');
        await page.mouse.click(pontos.a.x, pontos.a.y);
        await page.waitForTimeout(150);
        await page.mouse.click(pontos.b.x, pontos.b.y);
        const offline = await esperarResumo('');
        afirmar.ok(/km · \d+ min \(carro\)$/.test(offline), 'sem internet, com a rede guardada: ' + offline);
        await contexto.setOffline(false);

        // remover a rede
        await page.click('.rota-rede button[aria-label^="Remover"]');
        await page.waitForSelector('#rota-redes-vazio:not([hidden])');
        afirmar.ok(await page.isDisabled('#rota-origem-mapa'), 'sem rede de novo');
        afirmar.semErros(erros);
        await contexto.close();
    }
};

/* Estilo da camada: o símbolo do ponto no mapa e o toque nele, a cor do preenchimento, o padrão só de contorno; a camada guardada com o estilo
 * antigo (traco) abre igual; o que se escolhe nas propriedades fica guardado. */
const { afirmar, esperarAte, abrir, mapaPronto } = require('../lib');

const COLECAO = (geometrias) => ({ name: 'c.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: geometrias.map((geometry, i) => ({ type: 'Feature', properties: { nome: 'F' + i }, geometry })) })) });
const PONTO = { type: 'Point', coordinates: [-34.95, -7.05] };
const VARIOS = { type: 'MultiPoint', coordinates: [[-34.9, -7.05], [-34.9, -7.1]] };
const AREA = { type: 'Polygon', coordinates: [[[-35, -7], [-34.98, -7], [-34.98, -7.02], [-35, -7.02], [-35, -7]]] };

module.exports = {
    nome: 'Estilo da camada: símbolo do ponto, preenchimento, só contorno e estilo guardado antes dos padrões comuns',
    async run(ctx) {
        const { page, erros } = await abrir(ctx);
        await mapaPronto(page);
        await page.setInputFiles('#camadas-arquivo', COLECAO([PONTO, AREA, VARIOS]));
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        const mudar = async (tipo, campos) => {
            await page.evaluate(async (t) => {
                const { state } = await import('./js/nucleo/aplicativo-estado.js');
                document.querySelector(`.camada-item[data-camada="${state.camadas.find(c => c.tipo === t).id}"] [data-acao=editar]`).click();
            }, tipo);
            await page.waitForSelector('#camada-dialog[open]');
            await page.evaluate((c) => Object.entries(c).forEach(([id, v]) => { const e = document.getElementById(id); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); }), campos);
            await page.click('#camada-salvar');
        };
        /** Cor (r, g, b, a) da camada do tipo no ponto do mapa, deslocado de dx px; as outras camadas e o mapa base ficam ocultos na leitura */
        const cor = (tipo, [lon, lat], dx = 0) => page.evaluate(async ([t, x, y, d]) => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const { mapaAberto: m } = await import('./js/mapa/mapa.js'), alvo = __camada('camada-' + state.camadas.find(c => c.tipo === t).id);
            const outras = m.ol.getAllLayers().filter(c => c !== alvo && c.getVisible());
            outras.forEach(c => c.setVisible(false));
            __mapaTeste.setView([y, x], 14);
            m.ol.renderSync();
            const { x: px, y: py } = m.tela([x, y]), cv = document.querySelector('#mapa .ol-layer canvas');
            const cor = [...cv.getContext('2d').getImageData(Math.round(px) + d, Math.round(py), 1, 1).data];
            outras.forEach(c => c.setVisible(true));
            return cor;
        }, [tipo, lon, lat, dx]);

        await mudar('ponto', { 'camada-ponto': 'quadrado', 'camada-tamanho': '12', 'camada-fill': '#0000ff', 'camada-cor': '#ff0000' });
        const centro = await cor('ponto', PONTO.coordinates), canto = await cor('ponto', PONTO.coordinates, 9);
        afirmar.ok(centro && centro[2] > 200 && centro[0] < 30 && canto && canto[2] > 200, 'quadrado azul no mapa: ' + JSON.stringify([centro, canto]));
        const outro = await cor('ponto', VARIOS.coordinates[1], 9);
        afirmar.ok(outro && outro[2] > 200, 'o símbolo em cada ponto de um multiponto: ' + JSON.stringify(outro));
        await cor('ponto', PONTO.coordinates);
        await mudar('ponto', { 'camada-transp': '100' });
        const oco = await cor('ponto', PONTO.coordinates);
        afirmar.ok(oco && oco[3] === 0, 'ponto com o preenchimento invisível: ' + JSON.stringify(oco));
        await mudar('ponto', { 'camada-transp': '10' });
        // o símbolo responde ao toque com Selecionar
        const pos = await page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            document.querySelector(`.camada-item[data-camada="${state.camadas.find(c => c.tipo === 'ponto').id}"]`).click();
            state.ferramenta = 'selecionar';
            return __mapaTeste.tela(-34.95, -7.05);
        });
        await page.mouse.click(pos[0] + 8, pos[1] + 8);
        await esperarAte(page, async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); return state.feicaoAtual && state.feicaoAtual.chave === 0; }, { timeout: 5000 });
        const destaque = await cor('ponto', PONTO.coordinates);
        afirmar.ok(destaque && destaque[0] > 200 && destaque[1] > 200 && destaque[2] < 60, 'feição escolhida em amarelo, com o símbolo dela: ' + JSON.stringify(destaque));

        const meio = [-34.99, -7.01];
        await mudar('poligono', { 'camada-fill': '#00ff00', 'camada-transp': '0' });
        const verde = await cor('poligono', meio);
        afirmar.ok(verde && verde[1] > 250 && verde[0] < 5 && verde[3] === 255, 'preenchimento na cor escolhida: ' + JSON.stringify(verde));
        // transparência do traço: a cor da borda deixa ver o fundo
        const borda = [-34.99, -7];
        await mudar('poligono', { 'camada-cor': '#ff0000', 'camada-largura': '10', 'camada-transp-traco': '50' });
        await mudar('poligono', { 'camada-padrao': 'linha' });
        const meia = await cor('poligono', borda);
        afirmar.ok(meia && meia[0] > 250 && Math.abs(meia[3] - 128) < 4, 'traço com 50% de transparência: ' + JSON.stringify(meia));
        const vazio = await cor('poligono', meio);
        afirmar.ok(!vazio || vazio[3] === 0, 'somente contorno: sem preenchimento: ' + JSON.stringify(vazio));

        // guardado e lido de volta; a camada antiga, só com `traco`, abre com o mesmo aspecto
        const r = await page.evaluate(async () => {
            const { lerProjeto } = await import('./js/persistencia/projeto.js'), { opcoesDoEstilo } = await import('./js/nucleo/camadas-regras.js'), { state } = await import('./js/nucleo/aplicativo-estado.js');
            await new Promise(ok => setTimeout(ok, 300));
            const estilo = (c) => [c.tipo, c.padrao, c.ponto, c.cor, c.preenchimento, c.espessura, c.transparencia, c.transpTraco, c.transpPonto, c.raio];
            const lidas = (await lerProjeto()).camadas.map(estilo), agora = state.camadas.map(estilo);
            const velha = (tipo, traco) => ({ id: tipo + traco, nome: tipo + traco, tipo, origem: 'arquivo', visivel: true, cor: '#ffd400', espessura: 3, traco, transparencia: 40, raio: 7, feicoes: [] });
            const { armazenamento } = await import('./base/plataforma/persistencia/armazenamento.js');
            const feicao = (geometry) => ({ type: 'Feature', geometry, properties: {} }), linha = { type: 'LineString', coordinates: [[-35, -7], [-34, -7]] }, area = { type: 'Polygon', coordinates: [[[-35, -7], [-34, -7], [-34, -8], [-35, -7]]] };
            const velhas = [velha('poligono', 'continuo'), velha('poligono', 'tracejado'), velha('poligono', 'pontilhado'), velha('linha', 'tracejado'), velha('ponto', 'continuo'), { ...velha('misto', 'tracejado'), feicoes: [feicao(linha), feicao(area)] }];
            await armazenamento().set({ 'emimap.camadas': velhas });
            const lerVelhas = (await lerProjeto()).camadas;
            const antigas = lerVelhas.map(c => { const o = opcoesDoEstilo(c); return [c.tipo, o.color, o.weight, !!o.dashArray, o.lineCap, o.fillColor, o.fillOpacity, o.radius, o.ponto]; });
            return { lidas, agora, antigas };
        });
        afirmar.igual(r.lidas, r.agora, 'estilo guardado');
        const base = (tipo, tracejado, ponta, opacidade) => [tipo, '#ffd400', 3, tracejado, ponta, '#ffd400', opacidade, 7, 'circulo'];
        afirmar.igual(r.antigas, [base('poligono', false, 'butt', 0.6), base('poligono', true, 'butt', 0.6), base('poligono', true, 'round', 0.6), base('linha', true, 'butt', 0), base('ponto', false, 'butt', 0.6),
            base('linha', true, 'butt', 0), base('poligono', true, 'butt', 0.6)], 'estilo antigo: cor, largura, tracejado e preenchimento de antes, também na mista separada por tipo');
        afirmar.semErros(erros);
        await page.close();
    },
};

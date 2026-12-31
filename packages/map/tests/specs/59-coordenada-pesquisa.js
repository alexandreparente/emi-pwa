/* Barra de pesquisa, modo Lat, lon: leitura da coordenada digitada (nucleo/coordenada-ler.js: graus decimais e graus, minutos e
 * segundos, letras, sinal, ordem, casos que não são um par) e, no Chromium, a opção no seletor, a coordenada identificada na lista
 * ao digitar, no formato de Configurações > Unidades, o mapa centrado, a marca, Criar camada e a saída do modo. */
const { afirmar, modulo } = require('../lib');
const { abrirMapa } = require('./01-carga');

async function regras() {
    const { lerLatLon } = await modulo('js/nucleo/coordenada-ler.js');
    const { textoCoordenada } = await modulo('base/nucleo/geo/textos.js');
    const ler = (t) => { const c = lerLatLon(t); return c && `${c.lat.toFixed(4)} ${c.lon.toFixed(4)} ${c.formato}`; };
    const dec = '-7.1235 -34.5679 decimal', gms = '-7.1235 -34.5679 gms';
    for (const t of ['-7,123456°, -34,567890°', '-7.123456, -34.567890', '-7.123456,-34.567890', '-7,123456,-34,567890', '-7,123456 -34,567890', '-7,123456; -34,567890',
        '7,123456 S 34,567890 W', '7,123456°s, 34,567890°o', '−7,123456 −34,567890']) afirmar.igual(ler(t), dec, 'decimal: ' + t);
    for (const t of ['7°07\'24,44"S, 34°34\'04,40"W', '7°07′24.44″S 34°34′04.40″O', '7º07\'24,44\'\'S34º34\'04,40\'\'W', '-7°07\'24,44" -34°34\'04,40"', '7 07 24,44 S 34 34 04,40 W', '-7 07 24,44 -34 34 04,40'])
        afirmar.igual(ler(t), gms, 'graus, minutos e segundos: ' + t);
    // o que o aplicativo escreve, nos dois formatos, ele lê de volta
    for (const formato of ['decimal', 'gms']) for (const [lat, lon] of [[-7.123456, -34.56789], [2.5, -60.25], [48.8584, 2.2945]]) {
        const c = lerLatLon(textoCoordenada(lat, lon, formato));
        afirmar.ok(Math.abs(c.lat - lat) < 1e-5 && Math.abs(c.lon - lon) < 1e-5, `ida e volta em ${formato}: ${lat} ${lon}`);
    }
    // a ordem é sempre latitude, longitude, também quando a outra cairia no Brasil
    afirmar.igual(ler('-34,567890 -7,123456'), '-34.5679 -7.1235 decimal', 'sem letra: a primeira é a latitude');
    afirmar.igual(ler('7,123456 S 34,567890'), '-7.1235 34.5679 decimal', 'uma letra só, na latitude');
    for (const t of ['34,567890 W 7,123456 S', '34,567890 W 7,123456', '34,567890 7,123456 S', '34°34\'04,40"W 7°07\'24,44"S', '-120,5 45']) afirmar.igual(ler(t), null, 'longitude primeiro não é aceita: ' + t);
    for (const t of ['', '-7', '-7,115', '7°07\'24"S', 'Casa', '-7 S 34 S', '-7 N -34 W', '7°60\'00"S 34°00\'00"W', '95 200', '290123 9212345']) afirmar.igual(ler(t), null, 'não é um par válido: ' + t);
}

module.exports = {
    nome: 'Barra de pesquisa: Lat, lon (formatos, ordem, coordenada identificada na lista, mapa centrado e marca)',
    async run(ctx) {
        await regras();
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const itens = () => page.$$eval('#pesquisa-resultados:not([hidden]) .pesquisa-item', els => els.map(e => [...e.querySelectorAll('.pesquisa-item-textos > span')].map(s => s.textContent)));
        const espera = (n) => page.waitForFunction((q) => document.querySelectorAll('#pesquisa-resultados:not([hidden]) .pesquisa-item').length === q, n);
        const marcas = () => page.$$eval('.coordenada-marca', els => els.length);

        await page.click('#pesquisa-modo');
        afirmar.igual((await page.textContent('#pesquisa-menu-xy')).trim(), 'Lat, lon', 'opção no seletor');
        await page.click('#pesquisa-menu-xy');
        afirmar.ok(await page.evaluate(() => document.activeElement.id === 'pesquisa-campo' && document.getElementById('pesquisa').dataset.modo === 'xy'), 'campo aberto, sem camada selecionada');
        await page.keyboard.type('-7,1');
        await page.waitForSelector('#pesquisa-resultados:not([hidden]) .pesquisa-resumo');
        afirmar.igual(await itens(), [], 'incompleta: só a orientação');
        await page.fill('#pesquisa-campo', '34,5 W 7,1 S');
        await page.waitForTimeout(300);
        afirmar.ok((await itens()).length === 0 && /a latitude e depois a longitude/.test(await page.textContent('#pesquisa-resultados')), 'longitude primeiro, com letras: só a orientação');
        await page.fill('#pesquisa-campo', '7°07\'24,44"S 34°34\'04,40"W');
        await espera(1);
        afirmar.igual(await itens(), [['-7,123456°, -34,567889°', 'Latitude, longitude']], 'identificada, no formato das Configurações');
        await page.keyboard.press('Enter');
        await page.waitForSelector('.coordenada-marca');
        // a ponta da marca fica no ponto, no centro do mapa
        const desvio = () => page.evaluate(() => { const m = document.getElementById('mapa').getBoundingClientRect(), i = document.querySelector('.coordenada-marca .icone').getBoundingClientRect(); return [(i.left + i.right) / 2 - (m.left + m.right) / 2, i.bottom - (m.top + m.bottom) / 2]; });
        let d = await desvio();
        for (let k = 0; k < 50 && !(Math.abs(d[0]) < 2 && Math.abs(d[1]) < 3); k++) { await page.waitForTimeout(100); d = await desvio(); }   // o mapa se redesenha no quadro seguinte
        afirmar.ok(Math.abs(d[0]) < 2 && Math.abs(d[1]) < 3, 'marca no centro do mapa: ' + d);
        afirmar.ok(await page.isHidden('#pesquisa-resultados'), 'lista fechada');
        afirmar.igual(await page.textContent('#coordenada-resumo'), '-7,123456°, -34,567889°', 'a coordenada ao lado de Criar camada');
        await page.click('#coordenada-camada');
        const camada = await page.evaluate(async () => {
            const c = (await import('./js/nucleo/aplicativo-estado.js')).state.camadas.find(x => x.nome === 'Coordenadas');
            return c && { tipo: c.tipo, n: c.feicoes.length, nome: c.feicoes[0].properties.nome, xy: c.feicoes[0].geometry.coordinates.map(v => v.toFixed(6)) };
        });
        afirmar.igual(camada, { tipo: 'ponto', n: 1, nome: '-7,123456°, -34,567889°', xy: ['-34.567889', '-7.123456'] }, 'camada Coordenadas com o ponto');
        // o botão passa a dizer a camada; o menu oferece as criadas pelo aplicativo e Nova camada
        const pontos = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas.filter(c => c.recebe === 'Coordenadas').map(c => `${c.nome}:${c.feicoes.length}`).sort());
        // depois de gravar, o diálogo fecha (a marca e o texto ficam); Enter o abre de novo
        const deNovo = async () => { await page.focus('#pesquisa-campo'); await page.keyboard.press('Enter'); await page.waitForSelector('#coordenada-camada:visible'); };
        afirmar.ok(await page.isHidden('#coordenada-detalhe') && await marcas() === 1 && await page.isHidden('#pesquisa-resultados'), 'gravado: o diálogo fecha, a marca fica');
        await deNovo();
        afirmar.igual(await page.textContent('#coordenada-camada'), 'Adicionar a Coordenadas', 'o botão diz a camada');
        await page.click('#coordenada-camada-abrir');
        await page.click('#coordenada-camada-menu .pesquisa-menu-item:has-text("Nova camada")');
        afirmar.igual([await pontos(), await page.textContent('#coordenada-camada')], [['Coordenadas:1'], 'Criar camada'], 'Nova camada só muda o destino: nada é gravado');
        await page.click('#coordenada-camada');
        afirmar.igual(await pontos(), ['Coordenadas (2):1', 'Coordenadas:1'], 'o botão cria a camada já com o ponto');
        await deNovo();
        await page.click('#coordenada-camada-abrir');
        await page.click('#coordenada-camada-menu .pesquisa-menu-item:has-text("Coordenadas") >> nth=1');
        afirmar.igual([await pontos(), await page.textContent('#coordenada-camada')], [['Coordenadas (2):1', 'Coordenadas:1'], 'Adicionar a Coordenadas'], 'escolher a outra só muda o destino');
        await page.click('#coordenada-camada');
        afirmar.igual(await pontos(), ['Coordenadas (2):1', 'Coordenadas:2'], 'o botão grava na escolhida');
        afirmar.ok(await page.isHidden('#coordenada-detalhe'), 'fecha de novo');

        await page.evaluate(async () => { (await import('./js/nucleo/aplicativo-estado.js')).state.preferencias.coordenadas = 'gms'; });
        await page.fill('#pesquisa-campo', '48.8584, 2.2945');
        await page.waitForFunction(() => /^48/.test(document.querySelector('#pesquisa-resultados .pesquisa-item-nome')?.textContent));   // a lista do texto anterior reabre no foco
        afirmar.igual(await itens(), [['48°51\'30,24"N, 2°17\'40,20"E', 'Latitude, longitude']], 'formato gms; uma leitura só');
        afirmar.ok(await marcas() === 0 && await page.isHidden('#coordenada-camada'), 'mudar o texto tira a marca e o botão');
        await page.click('#pesquisa-ir');
        afirmar.igual(await marcas(), 1, '↵ vai a ela');
        await page.click('#pesquisa-limpar');
        afirmar.igual([await marcas(), await page.inputValue('#pesquisa-campo')], [0, ''], '× limpa o texto e a marca');
        // Enter logo depois de digitar vale para o texto novo
        await page.keyboard.type('-15,8 -47,9');
        await page.keyboard.press('Enter');
        afirmar.igual(await marcas(), 1, 'Enter sem esperar a lista');
        await page.keyboard.press('Escape');
        afirmar.ok(await marcas() === 0 && await page.isVisible('#pesquisa-nome'), 'Esc volta ao início');
        afirmar.semErros(erros);
        await page.close();
    }
};

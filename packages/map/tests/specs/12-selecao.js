/* Pan e Selecionar (Chromium): o Pan só move o mapa (tocar numa feição não a escolhe); Selecionar escolhe só feições da
 * camada selecionada na lista, mesmo com outra camada por cima; tocar fora tira a escolha; trocar a camada selecionada
 * também; a escolha aparece em Identificar feição; em edição, Selecionar escolhe a feição do desenho (Terra Draw). */
const { afirmar, ligarSelecionar, aba, tocarFerramenta } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quadrado = (nome, x0, x1) => ({ name: nome + '.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: { name: nome.toUpperCase() }, geometry: { type: 'Polygon', coordinates: [[[x0, -15.8], [x1, -15.8], [x1, -15.79], [x0, -15.79], [x0, -15.8]]] } }] })) });

module.exports = {
    nome: 'Pan e Selecionar: só a camada selecionada, outra camada por cima não atrapalha, Identificar feição, edição',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        await page.setInputFiles('#camadas-arquivo', quadrado('quad-a', -47.9, -47.89));
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await page.setInputFiles('#camadas-arquivo', quadrado('quad-b', -47.895, -47.885));   // por cima, cobre a metade direita de A
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        await page.click('.camada-item:has-text("quad-a") .queue-item-name');
        await page.click('.camada-item:has-text("quad-a") [title="Enquadrar"]');
        await page.waitForTimeout(500);

        const estado = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const a = state.feicaoAtual, c = a && state.camadas.find(x => x.id === a.camada);
            return { ferramenta: state.ferramenta, camada: c ? c.nome : null, chave: a ? typeof a.chave : null };
        });
        /** Pontos na tela: só A (quarto esquerdo), A sob B (meio da sobreposição), só B e fora */
        const pts = await page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const r = (nome) => __formas(`camada-${state.camadas.find(c => c.nome === nome).id}`)[0].getBoundingClientRect();
            const a = r('quad-a'), b = r('quad-b'), y = a.y + a.height / 2;
            return { soA: [a.x + a.width * 0.2, y], sobreposta: [a.x + a.width * 0.75, y], soB: [b.right - b.width * 0.2, y], fora: [a.x - 60, y] };
        });
        const tocar = async ([x, y]) => { await page.mouse.click(x, y); await page.waitForTimeout(250); };

        afirmar.igual((await estado()).ferramenta, 'pan', 'ao abrir, Selecionar desligado (pan)');
        await tocar(pts.soA);
        afirmar.igual((await estado()).camada, null, 'com o Pan, tocar numa feição não a escolhe');

        await page.click('#ferr-selecionar');
        await tocar(pts.sobreposta);
        afirmar.igual((await estado()).camada, 'quad-a', 'Selecionar escolhe a feição da camada selecionada, mesmo com a outra por cima');
        await aba(page, 'identificar');
        afirmar.ok(/^quad-a: feição 1$/.test(await page.innerText('#identificar-titulo')), 'Identificar feição mostra a feição selecionada');
        await tocar(pts.soB);
        afirmar.igual((await estado()).camada, null, 'feição de outra camada não é escolhida (e tocar fora tira a escolha)');
        afirmar.ok(await page.isVisible('#identificar-vazio'), 'Identificar sem feição');
        await tocar(pts.soA);
        afirmar.igual((await estado()).camada, 'quad-a', 'escolhida de novo');
        await tocar(pts.fora);
        afirmar.igual((await estado()).camada, null, 'tocar fora das feições tira a escolha');
        await tocar(pts.soA);
        await page.click('#ferr-selecionar');
        afirmar.igual(await estado(), { ferramenta: 'pan', camada: null, chave: null }, 'desligar Selecionar tira a escolha');
        // com ele desligado, a escolha da tabela ou da pesquisa vale; ligar não a tira, desligar tira
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); state.feicaoAtual = { camada: state.selecionada, chave: 0 }; bus.emit('feicao-atual', state.feicaoAtual); });
        await page.click('#ferr-selecionar');
        afirmar.igual((await estado()).camada, 'quad-a', 'ligar Selecionar mantém a escolha feita na tabela');
        await aba(page, 'camadas');
        await page.click('.camada-item:has-text("quad-b") .queue-item-name');
        afirmar.igual((await estado()).camada, null, 'trocar a camada selecionada tira a escolha');

        // em edição: Selecionar escolhe no desenho (Terra Draw); a feição aparece em Identificar
        await page.click('.camada-item:has-text("quad-a") .queue-item-name');
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.camada-em-edicao');
        await ligarSelecionar(page);   // ao entrar na edição, o app pode já tê-lo ligado
        await tocar(pts.soA);
        const ed = await estado();
        afirmar.ok(ed.camada === 'quad-a' && ed.chave === 'string' && /^quad-a: feição 1$/.test(await page.innerText('#identificar-titulo')), 'em edição, a feição selecionada no desenho: ' + JSON.stringify(ed));
        afirmar.ok(!(await page.isDisabled('#ferr-excluir')), 'as ferramentas de edição atuam na feição selecionada (Excluir ativo)');
        await page.click('#ferr-selecionar');   // estava ligado: desliga
        afirmar.igual(await estado(), { ferramenta: 'pan', camada: null, chave: null }, 'em edição, Selecionar desligado: pan, sem feição escolhida');
        await aba(page, 'identificar');
        afirmar.igual([await page.isDisabled('#ferr-copiar'), await page.isVisible('#identificar-vazio')], [true, true], 'Copiar feição inativo e Identificar vazio');
        // edição inerte: desligar Selecionar com a outra camada selecionada também esquece a feição da em edição
        await page.click('#ferr-selecionar');
        await tocar(pts.soA);
        await aba(page, 'camadas');
        await page.click('.camada-item:has-text("quad-b") .queue-item-name');
        await page.click('#ferr-selecionar');
        await page.click('.camada-item:has-text("quad-a") .queue-item-name');
        afirmar.igual(await estado(), { ferramenta: 'pan', camada: null, chave: null }, 'de volta à camada em edição: Selecionar segue desligado, sem feição escolhida');
        await tocarFerramenta(page, 'editar');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        afirmar.igual((await estado()).ferramenta, 'pan', 'sai da edição com Selecionar desligado (pan)');
        afirmar.semErros(erros);
        await page.close();
    }
};

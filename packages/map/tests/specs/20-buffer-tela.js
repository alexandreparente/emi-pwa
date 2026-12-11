/* Buffer (Chromium): o botão da caixa de ferramentas fica inativo sem feição escolhida; com a linha escolhida na tabela,
 * fora da edição, a janela pede a distância, recusa zero e põe o buffer na camada "Buffers" (criada na primeira vez); o
 * item Criar buffer do menu de contexto põe o segundo na mesma camada; a tabela não tem o botão. */
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quadrado = { name: 'lote.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: { name: 'Lote 1' }, geometry: { type: 'Polygon', coordinates: [[[-47.9, -15.8], [-47.89, -15.8], [-47.89, -15.79], [-47.9, -15.79], [-47.9, -15.8]]] } }] })) };

module.exports = {
    nome: 'Buffer na tela: botão da caixa de ferramentas (inativo sem feição), janela da distância, recusa zero, camada "Buffers"; menu de contexto',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        await page.setInputFiles('#camadas-arquivo', quadrado);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await page.click('.camada-item:has-text("lote") .queue-item-name');
        await page.click('.camada-item:has-text("lote") [title="Enquadrar a camada"]');
        await page.waitForTimeout(500);
        await page.click('#tabela-abrir');
        await page.waitForSelector('#tabela-corpo .tabela-linha');
        afirmar.ok(await page.isDisabled('#ferr-buffer') && !(await page.$('#tabela-buffer')), 'sem feição escolhida, Buffer inativo (e fora da tabela)');
        await page.click('#tabela-corpo .tabela-linha .col-numero');
        afirmar.ok(!(await page.isDisabled('#ferr-buffer')), 'com a linha escolhida (fora da edição), Buffer ativo');
        const r = await page.evaluate(() => document.querySelector('[class*="leaflet-camada-"] path').getBoundingClientRect().toJSON());

        await page.click('#ferr-buffer');
        await page.waitForSelector('#buffer-dialog[open]');
        await page.fill('#buffer-distancia', '0');
        await page.click('#buffer-ok');
        afirmar.ok(/maior que zero/.test(await page.innerText('#buffer-erro')) && await page.evaluate(() => document.getElementById('buffer-dialog').open), 'distância zero recusada, a janela fica');
        await page.fill('#buffer-distancia', '50');
        await page.click('#buffer-ok');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        const camadas = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return state.camadas.map(c => ({ nome: c.nome, tipo: c.tipo, n: c.feicoes.length, props: c.feicoes.map(f => f.properties) }));
        });
        let cs = await camadas();
        const b = cs.find(c => c.nome === 'Buffers');
        afirmar.ok(b && b.tipo === 'poligono' && b.n === 1 && b.props[0].distancia_m === 50 && b.props[0].nome === 'Buffer de 50 m: Lote 1', 'camada Buffers com o buffer: ' + JSON.stringify(b));
        afirmar.ok(!(await page.evaluate(() => document.getElementById('buffer-dialog').open)), 'a janela fecha');

        // menu de contexto da feição: o segundo buffer vai para a mesma camada
        await page.mouse.click(r.x + r.width * 0.1, r.y + r.height * 0.1, { button: 'right' });
        await page.click('.menu-contexto .br-item:has-text("Criar buffer")');
        await page.waitForSelector('#buffer-dialog[open]');
        await page.fill('#buffer-distancia', '12.5');
        await page.press('#buffer-distancia', 'Enter');
        await page.waitForTimeout(300);
        cs = await camadas();
        const bs = cs.find(c => c.nome === 'Buffers');
        afirmar.ok(cs.length === 2 && bs.n === 2 && /^Buffer de 12,5 m: /.test(bs.props[1].nome) && bs.props[1].distancia_m === 12.5, 'segundo buffer (menu de contexto) na mesma camada: ' + JSON.stringify(bs.props[1]));
        await page.close();
        afirmar.semErros(erros);
    }
};

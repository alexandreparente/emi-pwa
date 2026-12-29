/* Buffer e Centroide (Chromium): os botões da caixa de ferramentas ficam inativos sem camada selecionada; com a camada
 * selecionada na lista, fora da edição, Buffer pede a distância, recusa zero e põe o buffer de cada feição numa camada
 * nova "lote (buffer)", com os atributos e a distância; Centroide põe o ponto na superfície de cada polígono, dentro
 * dele, em "lote (centroide)"; os itens do menu de contexto fazem o mesmo com a camada da feição tocada, numa camada nova a
 * cada vez; a tabela não tem o botão Buffer. O campo Lados só aparece na camada de linhas: Ambos por padrão; Esquerda e
 * Direita põem o buffer do lado certo da linha. */
const { afirmar, aba, tocarFerramenta } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quad = (x, y) => [[[x, y], [x + 0.01, y], [x + 0.01, y + 0.01], [x, y + 0.01], [x, y]]];
const lote = { name: 'lote.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { name: 'Lote 1' }, geometry: { type: 'Polygon', coordinates: quad(-47.9, -15.8) } },
    { type: 'Feature', properties: { name: 'Lote 2' }, geometry: { type: 'Polygon', coordinates: quad(-47.88, -15.8) } }] })) };

module.exports = {
    nome: 'Buffer e Centroide na tela: botões da caixa (inativos sem camada), de todas as feições da camada, em "camada (buffer)" e "camada (centroide)"; menu de contexto',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        await page.setInputFiles('#camadas-arquivo', lote);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        const camadas = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return state.camadas.map(c => ({ nome: c.nome, tipo: c.tipo, n: c.feicoes.length, props: c.feicoes.map(f => f.properties), geoms: c.feicoes.map(f => f.geometry) }));
        });
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); state.selecionada = null; bus.emit('selecionada', null); });
        afirmar.ok(await page.isDisabled('#ferr-buffer') && await page.isDisabled('#ferr-centroide'), 'sem camada selecionada, Buffer e Centroide inativos');
        await page.click('.camada-item:has-text("lote") .queue-item-name');
        await page.click('.camada-item:has-text("lote") [title="Enquadrar"]');
        await page.waitForTimeout(500);
        afirmar.ok(!(await page.isDisabled('#ferr-buffer')) && !(await page.isDisabled('#ferr-centroide')), 'com a camada selecionada (fora da edição), Buffer e Centroide ativos');
        await aba(page, 'tabela');
        await page.waitForSelector('#tabela-corpo .tabela-linha');
        afirmar.ok(!(await page.$('#tabela-buffer')), 'a tabela não tem o botão Buffer');
        await aba(page, 'camadas');

        await tocarFerramenta(page, 'buffer');
        await page.waitForSelector('#buffer-dialog[open]');
        afirmar.ok(!(await page.isVisible('#buffer-lados')), 'camada de polígonos: sem o campo Lados');
        afirmar.ok(await page.isDisabled('#buffer-selecionadas'), 'sem feição selecionada, Apenas feições selecionadas inativa');
        await page.fill('#buffer-distancia', '0');
        await page.click('#buffer-ok');
        afirmar.ok(/maior que zero/.test(await page.innerText('#buffer-erro')) && await page.evaluate(() => document.getElementById('buffer-dialog').open), 'distância zero recusada, a janela fica');
        await page.fill('#buffer-distancia', '50');
        await page.click('#buffer-ok');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        let cs = await camadas();
        const b = cs.find(c => c.nome === 'lote (buffer)');
        afirmar.ok(b && b.tipo === 'poligono' && b.n === 2 && b.props.every(p => p.distancia_m === 50) && b.props.map(p => p.nome).join() === 'Lote 1,Lote 2',
            'camada "lote (buffer)" com o buffer de cada feição: ' + JSON.stringify(b && b.props));
        afirmar.ok(!(await page.evaluate(() => document.getElementById('buffer-dialog').open)), 'a janela fecha');

        await page.click('.camada-item:has-text("lote"):not(:has-text("buffer")) .queue-item-name');
        await tocarFerramenta(page, 'centroide');
        await page.waitForSelector('#centroide-dialog[open]');
        afirmar.ok(await page.isDisabled('#centroide-selecionadas') && !(await page.isChecked('#centroide-partes')), 'Centroide: sem feição selecionada, Apenas feições selecionadas inativa; cada parte, desmarcada');
        await page.click('#centroide-ok');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 3);
        cs = await camadas();
        const c = cs.find(x => x.nome === 'lote (centroide)');
        const dentro = c && c.geoms.every((g, i) => { const [x, y] = g.coordinates, x0 = i === 0 ? -47.9 : -47.88; return x > x0 && x < x0 + 0.01 && y > -15.8 && y < -15.79; });
        afirmar.ok(c && c.tipo === 'ponto' && c.n === 2 && dentro && c.props.map(p => p.nome).join() === 'Lote 1,Lote 2', 'camada "lote (centroide)" com um ponto dentro de cada polígono: ' + JSON.stringify(c));

        // menu de contexto: a camada da feição tocada, numa camada nova
        for (const n of ['(buffer)', '(centroide)']) await page.click(`.camada-item:has-text("${n}") .queue-item-move[title="Ocultar"]`);
        await page.click('.camada-item:has-text("lote"):not(:has-text("buffer")):not(:has-text("centroide")) [title="Enquadrar"]');
        await page.click('.camada-item:has-text("lote"):not(:has-text("buffer")):not(:has-text("centroide")) .queue-item-name');   // o menu de feição vale para a camada selecionada
        await page.waitForTimeout(500);
        const r = await page.evaluate(() => [...__formas('camada-')].map(p => p.getBoundingClientRect().toJSON()).find(x => x.width > 0));
        await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2, { button: 'right' });
        await page.click('.menu-contexto .br-item:has-text("Criar buffer")');
        await page.waitForSelector('#buffer-dialog[open]');
        await page.fill('#buffer-distancia', '12.5');
        await page.press('#buffer-distancia', 'Enter');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 4);
        cs = await camadas();
        const b2 = cs.find(x => x.nome === 'lote (buffer) (2)');
        afirmar.ok(b2 && b2.n === 2 && b2.props.every(p => p.distancia_m === 12.5), 'segundo buffer (menu de contexto) numa camada nova: ' + JSON.stringify(cs.map(x => x.nome)));

        // linha de sul para norte: a esquerda é o oeste e a direita, o leste
        const via = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Via' }, geometry: { type: 'LineString', coordinates: [[-47.85, -15.8], [-47.85, -15.79]] } }] };
        await page.setInputFiles('#camadas-arquivo', { name: 'via.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(via)) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 5);
        const LADOS = { ambos: [true, true], esquerda: [true, false], direita: [false, true] };
        let n = 5;
        for (const [lado, esperado] of Object.entries(LADOS)) {
            await page.click('.camada-item:has-text("via"):not(:has-text("buffer")) .queue-item-name');
            await tocarFerramenta(page, 'buffer');
            await page.waitForSelector('#buffer-dialog[open]');
            afirmar.ok(await page.isVisible('#buffer-lados'), 'camada de linhas: campo Lados');
            if (lado === 'ambos') afirmar.igual(await page.isChecked('#buffer-lados-ambos'), true, 'Ambos por padrão');
            else await page.click(`label[for="buffer-lados-${lado}"]`);
            await page.click('#buffer-ok');
            n++;
            await page.waitForFunction((k) => document.querySelectorAll('.camada-item').length === k, n);
            const nova = (await camadas()).find(x => x.nome === 'via (buffer)' + (n > 6 ? ` (${n - 5})` : ''));
            const xs = nova.geoms[0].coordinates.flat(2).filter((_, i) => i % 2 === 0);
            afirmar.igual([Math.min(...xs) < -47.85005, Math.max(...xs) > -47.84995], esperado, `buffer da linha, ${lado}: [oeste, leste]`);
        }
        // Apenas feições selecionadas: com a feição escolhida na tabela, só ela
        const escolherLote = async (i) => {
            await page.click('.camada-item:has-text("lote"):not(:has-text("buffer")):not(:has-text("centroide")) .queue-item-name');
            await page.evaluate(async (k) => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); state.feicaoAtual = { camada: state.selecionada, chave: k }; bus.emit('feicao-atual', state.feicaoAtual); }, i);
        };
        await escolherLote(1);
        await tocarFerramenta(page, 'buffer');
        await page.waitForSelector('#buffer-dialog[open]');
        afirmar.ok(!(await page.isDisabled('#buffer-selecionadas')) && !(await page.isChecked('#buffer-selecionadas')), 'com feição selecionada, a opção fica ativa e começa desmarcada');
        await page.click('label[for="buffer-selecionadas"]');
        await page.click('#buffer-ok');
        await page.waitForFunction((k) => document.querySelectorAll('.camada-item').length === k, ++n);
        afirmar.igual((await camadas())[0].props.map(p => p.nome), ['Lote 2'], 'buffer só da feição selecionada');
        await escolherLote(0);
        await tocarFerramenta(page, 'centroide');
        await page.click('label[for="centroide-selecionadas"]');
        await page.click('#centroide-ok');
        await page.waitForFunction((k) => document.querySelectorAll('.camada-item').length === k, ++n);
        afirmar.igual((await camadas())[0].props.map(p => p.nome), ['Lote 1'], 'centroide só da feição selecionada');

        // Criar centroide para cada parte: no multipolígono, um ponto por parte, com os atributos da feição
        const gleba = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Gleba' }, geometry: { type: 'MultiPolygon', coordinates: [quad(-47.8, -15.8), quad(-47.78, -15.8)] } }] };
        await page.setInputFiles('#camadas-arquivo', { name: 'gleba.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(gleba)) });
        await page.waitForFunction((k) => document.querySelectorAll('.camada-item').length === k, ++n);
        for (const partes of [false, true]) {
            await page.click('.camada-item:has-text("gleba"):not(:has-text("centroide")) .queue-item-name');
            await tocarFerramenta(page, 'centroide');
            if (partes) await page.click('label[for="centroide-partes"]');
            await page.click('#centroide-ok');
            await page.waitForFunction((k) => document.querySelectorAll('.camada-item').length === k, ++n);
            const { props, geoms } = (await camadas())[0];
            afirmar.igual(props.map(p => p.nome), partes ? ['Gleba', 'Gleba'] : ['Gleba'], partes ? 'um ponto por parte' : 'um ponto por feição');
            if (partes) afirmar.ok(geoms.every((g, i) => g.coordinates[0] > [-47.8, -47.78][i] && g.coordinates[0] < [-47.79, -47.77][i]), 'cada ponto dentro da parte dele: ' + JSON.stringify(geoms));
        }
        await page.close();
        afirmar.semErros(erros);
    }
};

/* Mover os mapas do layout (js/ui/ajuste-mapa.js): arrastar desloca o centro na medida exata da escala, sem mudá-la; Salvar guarda, Cancelar
 * e Centralizar desfazem; com a corrente ligada (padrão) os mapas se movem juntos, desligada cada um tem o seu centro; o GeoPDF e as definições seguem o que foi salvo; com outra camada principal, em
 * outro lugar, volta o automático. */
const path = require('path');
const { pathToFileURL } = require('url');
const { abrir, esperarRender, escolher, afirmar, RAIZ } = require('../lib');

module.exports = {
    nome: 'Mover mapa: arraste na escala, salvar, cancelar, centralizar, GeoPDF e definições',
    async run(ctx) {
        const { centroDoMapa, limparEnquadramentos } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/layout/compute.js')).href);
        const base = { zona: 23, sul: true, centro: [500000, 9000000] }, salvo = { m: { centro: [500100, 9000200], base } };
        afirmar.igual(centroDoMapa(salvo, 'm', base), [500100, 9000200], 'centro escolhido');
        afirmar.igual(centroDoMapa(salvo, 'outro', base), base.centro, 'outro mapa: automático');
        afirmar.igual(centroDoMapa(salvo, 'm', { ...base, centro: [500050, 9000000] }), [500050, 9000000], 'camada principal em outro lugar: automático');
        afirmar.igual(limparEnquadramentos({ ...salvo, x: { centro: ['a', 1], base }, y: null }), salvo, 'definições: só os bem formados');
        afirmar.igual([centroDoMapa({ '*': salvo.m }, 'qualquer', base), centroDoMapa({ '*': salvo.m, a: { centro: [1, 2], base } }, 'a', base)], [[500100, 9000200], [1, 2]], 'centro de todos; o próprio do mapa vale antes');
        afirmar.igual([limparEnquadramentos(undefined), limparEnquadramentos([1])], [{}, {}], 'definições sem enquadramentos');

        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        // um modelo com mais de um mapa
        const modelo = await page.evaluate(async () => {
            const { st, aplicarModelo } = window.__emilayout;
            for (const m of st.modelos) { await aplicarModelo(m.id); if (st.modelo.blocos.filter(b => b.tipo === 'mapa').length > 1) return m.id; }
            return null;
        });
        afirmar.ok(modelo, 'há modelo com mais de um mapa');
        await esperarRender(page);
        const doc = () => page.evaluate(() => { const d = window.__emilayout.st.doc; return { escala: d.escala, mapas: d.molduras.map(m => ({ id: m.id, escala: m.escala, mapW: m.mapW, w: m.w, q: m.quadro })) }; });
        const antes = await doc(), [m1, m2] = antes.mapas, sel = `.bk-mapa[data-bloco="${m1.id}"]`;
        const arrastar = async (dx, dy) => {
            const r = await page.locator(sel + ' svg.mp').boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
            await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await page.mouse.move(x + dx, y + dy, { steps: 3 }); await page.mouse.up();
            return m1.w / r.width * m1.escala / 1000;   // metros por pixel da tela
        };
        const botao = (nome) => page.click(`.mapa-barra button[title="${nome}"]`);
        const contorno = () => page.evaluate(s => document.querySelector(s + ' svg.mp').innerHTML.replace(/clip[a-z0-9]+/g, ''), sel);
        await page.locator(sel).scrollIntoViewIfNeeded();

        // sem a barra aberta, o arraste é da página: não abre o ajuste
        await arrastar(30, 0);
        afirmar.igual(await page.locator('.mapa-barra').count(), 0, 'arrastar a página não abre o ajuste');
        await page.locator(sel).scrollIntoViewIfNeeded();
        await page.click(sel);
        afirmar.igual(await page.$$eval('.mapa-barra button', bs => bs.map(b => b.title)), ['Mover o mapa', 'Mover todos os mapas juntos', 'Mover só este mapa', 'Centralizar', 'Cancelar', 'Salvar'], 'barra sem zoom');
        afirmar.ok(await page.isDisabled('#report-print-btn'), 'imprimir espera o ajuste');

        const corrente = () => page.$$eval('.mapa-barra button', bs => bs.slice(1, 3).map(b => b.getAttribute('aria-pressed')));
        afirmar.igual(await corrente(), ['true', 'false'], 'corrente ligada por padrão');

        // corrente ligada: todos os mapas no mesmo centro; dá para arrastar por qualquer um
        const meio = (q) => [(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2].map(v => Math.round(v * 100) / 100);
        const desenho2 = () => page.evaluate(s => document.querySelector(s + ' svg.mp').innerHTML.replace(/clip[a-z0-9]+/g, ''), `.bk-mapa[data-bloco="${m2.id}"]`);
        const d2 = await desenho2();
        await arrastar(60, 40);
        afirmar.ok(await desenho2() !== d2, 'o outro mapa acompanha o arraste');
        await botao('Salvar'); await esperarRender(page, 600);
        const juntos = await doc();
        afirmar.ok(JSON.stringify(juntos.mapas[0].q) !== JSON.stringify(m1.q), 'mapa movido');
        juntos.mapas.forEach(m => afirmar.igual(meio(m.q), meio(juntos.mapas[0].q), 'mesmo centro: ' + m.id));

        // desligar a corrente vale ao salvar; cancelar a mantém ligada
        await page.click(sel); await botao('Mover só este mapa');
        afirmar.igual(await corrente(), ['false', 'true'], 'corrente desligada');
        await botao('Cancelar'); await page.click(sel);
        afirmar.igual(await corrente(), ['true', 'false'], 'cancelar volta a corrente');
        await botao('Centralizar'); await botao('Mover só este mapa'); await botao('Salvar'); await esperarRender(page, 600);
        afirmar.igual((await doc()).mapas.map(m => m.q), antes.mapas.map(m => m.q), 'todos centralizados');
        await page.click(sel);
        afirmar.igual(await corrente(), ['false', 'true'], 'a escolha fica guardada');

        // daqui em diante, separados. cancelar: nada muda
        const desenho = await contorno();
        await arrastar(60, 40);
        afirmar.ok(await contorno() !== desenho, 'o desenho acompanha o arraste');
        await botao('Cancelar');
        afirmar.ok(await contorno() === desenho, 'cancelar volta ao desenho salvo');
        afirmar.ok(!await page.isDisabled('#report-print-btn'), 'imprimir de volta');

        // salvar: centro deslocado na medida da escala; o outro mapa e as escalas não mudam
        await page.click(sel);
        const mpp = await arrastar(60, 40);
        await botao('Salvar'); await esperarRender(page, 600);
        const depois = await doc(), q = depois.mapas[0].q;
        afirmar.perto(q.x0 - m1.q.x0, -60 * mpp, mpp, 'arrastar para a direita leva o quadro para oeste');
        afirmar.perto(q.y0 - m1.q.y0, 40 * mpp, mpp, 'arrastar para baixo leva o quadro para norte');
        afirmar.perto(q.x1 - q.x0, m1.q.x1 - m1.q.x0, 1e-6, 'mesma extensão: a escala é a mesma');
        afirmar.igual([depois.escala, depois.mapas[0].escala, depois.mapas[1]], [antes.escala, m1.escala, m2], 'escalas e o outro mapa iguais');
        const plano = await page.evaluate(async (id) => {
            const { planoGeorref } = await import('/js/nucleo/geopdf/georref.js'), { st } = window.__emilayout;
            return planoGeorref(st.modelo, st.doc).mapas.map(m => m.quadro);
        });
        afirmar.ok(plano.some(p => JSON.stringify(p) === JSON.stringify({ x0: q.x0, x1: q.x1, y0: q.y0, y1: q.y1 })), 'GeoPDF com o quadro salvo');

        // a escala trocada mantém o centro
        await escolher(page, 'escala', String(await page.evaluate(() => window.__emilayout.st.escalas.at(-1)))); await esperarRender(page, 600);
        const q2 = (await doc()).mapas[0].q;
        afirmar.perto((q2.x0 + q2.x1) / 2, (q.x0 + q.x1) / 2, 0.01, 'outra escala, mesmo centro');
        await escolher(page, 'escala', '0'); await esperarRender(page, 600);

        // um desenho do layout no meio do ajuste não o perde; setas do teclado; ida e volta das definições
        await page.click(sel);
        await page.keyboard.press('ArrowLeft');
        await page.fill('#titulo', 'Outro título'); await esperarRender(page, 600);
        afirmar.igual(await page.locator('.mapa-barra').count(), 1, 'o ajuste continua depois de um desenho');
        await botao('Salvar'); await esperarRender(page, 600);
        const q3 = (await doc()).mapas[0].q;
        afirmar.perto(q3.x0 - q.x0, -5 * m1.escala / 1000, 0.01, 'seta: 5 mm no papel');
        const volta = await page.evaluate(async () => {
            const { coletar } = await import('/js/ui/settings-file.js');
            return JSON.stringify(coletar());
        });
        await page.evaluate(() => { window.__emilayout.st.enquadramentos = {}; });
        await page.setInputFiles('#arq-def', { name: 'd.json', mimeType: 'application/json', buffer: Buffer.from(volta) });
        await esperarRender(page);
        afirmar.igual((await doc()).mapas[0].q, q3, 'definições reabertas: mesmo quadro');

        afirmar.igual((await doc()).mapas[1].q, m2.q, 'o outro mapa continua no lugar dele');
        afirmar.igual(await page.evaluate(() => window.__emilayout.st.mapasJuntos), false, 'corrente nas definições');

        // religar a corrente leva os outros para o centro deste
        await page.locator(sel).scrollIntoViewIfNeeded();
        await page.click(sel); await botao('Mover todos os mapas juntos'); await botao('Salvar'); await esperarRender(page, 600);
        const religados = await doc();
        religados.mapas.forEach(m => afirmar.igual(meio(m.q), meio(q3), 'religados no centro do mapa em ajuste: ' + m.id));

        // centralizar
        await page.locator(sel).scrollIntoViewIfNeeded();
        await page.click(sel); await botao('Centralizar'); await botao('Salvar'); await esperarRender(page, 600);
        afirmar.igual((await doc()).mapas.map(m => m.q), antes.mapas.map(m => m.q), 'centralizar: os quadros automáticos');
        afirmar.igual(await page.evaluate(() => window.__emilayout.st.enquadramentos), {}, 'sem ajuste guardado');
        afirmar.semErros(erros);
        await page.close();
    }
};

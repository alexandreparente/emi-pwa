/* Dividir e Separar feições múltiplas (Chromium). Numa camada de polígonos com um multipolígono de três partes: Dividir
 * fica ativo com ele selecionado e a linha de corte que atravessa só a parte do meio a divide em dois: a feição original
 * continua com três partes (as duas intactas e o maior pedaço) e o outro pedaço vira um polígono com os atributos copiados;
 * Desfazer volta o multipolígono.
 * Separar fica ativo só com feição múltipla: o toque numa parte a transforma numa feição com os mesmos atributos, a ferramenta
 * continua na original enquanto ela tiver duas ou mais partes, e na última volta a Selecionar; Desfazer e Refazer.
 * Numa camada de linhas com uma multilinha, Dividir parte só a linha cruzada e a multilinha continua (o pedaço maior fica nela).
 * Multipolígono de duas partes, selecionado tocando a parte a cortar (as partes vão para o desenho, explodidas): o corte
 * nela não desfaz o multipolígono (a parte intacta fica igual, com o pedaço maior), só o pedaço menor sai; Salvar grava assim. A caixa de ferramentas (com o botão novo)
 * cabe sem rolar em 1440×900 (fora e dentro da edição) e em 375×740; com mais botões que a altura (1440×600 na edição), rola
 * com a borda de baixo esmaecida. */
const { afirmar, ligarSelecionar, tocarFerramenta } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quad = (x0, x1, y0, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
const arquivo = (nome, features) => ({ name: nome, mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features })) });
const GLEBAS = arquivo('glebas.geojson', [{ type: 'Feature', properties: { name: 'Gleba', codigo: 'G1' },
    geometry: { type: 'MultiPolygon', coordinates: [quad(-47.90, -47.896, -15.80, -15.796), quad(-47.894, -47.890, -15.80, -15.796), quad(-47.888, -47.884, -15.80, -15.796)] } }]);
const DUPLA = arquivo('dupla.geojson', [{ type: 'Feature', properties: { name: 'Dupla', codigo: 'D1' },
    geometry: { type: 'MultiPolygon', coordinates: [quad(-47.90, -47.896, -15.80, -15.796), quad(-47.894, -47.890, -15.80, -15.796)] } }]);
const RIOS = arquivo('rios.geojson', [{ type: 'Feature', properties: { name: 'Rio' },
    geometry: { type: 'MultiLineString', coordinates: [[[-47.90, -15.80], [-47.89, -15.80]], [[-47.90, -15.79], [-47.89, -15.79]]] } }]);

module.exports = {
    nome: 'Dividir multipolígono e multilinha (só a parte atravessada) e Separar parte de feição múltipla; caixa de ferramentas sem rolar e, sem altura, rolando com a borda esmaecida',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1440, 900, { dicas: true });
        const estado = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return { ferramenta: state.ferramenta, rascunho: state.rascunho.map(f => `${f.geometry.type}${f.geometry.type.startsWith('Multi') ? f.geometry.coordinates.length : ''}:${f.properties.nome}:${f.properties.codigo || ''}`) };
        });
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);
        const ativo = (id) => page.evaluate((i) => !document.getElementById(i).disabled, id);
        const tocar = async ([x, y]) => { await page.mouse.click(x, y); await page.waitForTimeout(300); };
        const caixa = () => page.evaluate(() => { const c = document.getElementById('caixa-rolagem'), r = document.getElementById('caixa-ferramentas').getBoundingClientRect(), m = document.getElementById('mapa').getBoundingClientRect();
            return { rola: c.scrollHeight > c.clientHeight, dentro: r.bottom <= m.bottom, esmaecida: c.classList.contains('rola-abaixo') }; });
        afirmar.igual(await caixa(), { rola: false, dentro: true, esmaecida: false }, '1440×900, fora da edição: a caixa de ferramentas cabe, sem rolar');

        await page.setInputFiles('#camadas-arquivo', GLEBAS);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await page.click('#mapa-ajustar');
        await page.waitForTimeout(500);
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.camada-em-edicao');
        // na edição (barra de Edição), a caixa cabe; com a tela mais baixa que os botões, rola, dentro do mapa, com a
        // borda de baixo esmaecida até o fim
        await page.waitForTimeout(200);
        afirmar.igual(await caixa(), { rola: false, dentro: true, esmaecida: false }, '1440×900, na edição: a caixa cabe, sem rolar');
        await page.setViewportSize({ width: 1440, height: 500 });
        await page.waitForTimeout(300);
        afirmar.igual(await caixa(), { rola: true, dentro: true, esmaecida: true }, '1440×500, na edição: a caixa rola, com a borda de baixo esmaecida');
        await page.evaluate(() => { const c = document.getElementById('caixa-rolagem'); c.scrollTop = c.scrollHeight; });
        await page.waitForTimeout(100);
        afirmar.ok(!(await caixa()).esmaecida, 'rolada até o fim: sem o esmaecido');
        afirmar.ok(await page.evaluate(() => { const x = document.getElementById('ferr-ocultar').getBoundingClientRect(); return document.elementFromPoint(x.x + x.width / 2, x.y + x.height / 2).closest('#ferr-ocultar') !== null; }), 'o X fica à vista, fora da rolagem');
        await page.evaluate(() => { document.getElementById('caixa-rolagem').scrollTop = 0; });
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForTimeout(300);
        await ligarSelecionar(page);
        // centros das três partes, da esquerda para a direita: o Leaflet desenha o multipolígono num só caminho (painel das
        // múltiplas); as partes têm 0,004° de largura, com 0,002° entre elas (centros a 1/8, 1/2 e 7/8 da largura)
        const partes = () => page.evaluate(() => {
            const ps = [...__formas('multiplas')].map(p => p.getBoundingClientRect());
            if (ps.length !== 1) return [];
            const r = ps[0];
            return [1 / 8, 1 / 2, 7 / 8].map(f => [r.x + r.width * f, r.y + r.height / 2, r.height]);
        });
        let p = await partes();
        afirmar.igual(p.length, 3, 'o multipolígono aparece (um caminho, três partes)');
        afirmar.ok(!(await ativo('ferr-dividir')) && !(await ativo('ferr-separar')), 'sem seleção, Dividir e Separar inativos');
        await tocar(p[0]);
        afirmar.ok(await ativo('ferr-dividir') && await ativo('ferr-separar'), 'com o multipolígono selecionado, Dividir e Separar ativos');

        // Dividir: corte vertical só na parte do meio
        await page.click('#ferr-dividir');
        await page.waitForTimeout(200);
        afirmar.ok(/só as partes atravessadas/.test(await toast()), 'dica do Dividir na múltipla: ' + await toast());
        const [mx, my, mh] = p[1];
        await page.mouse.click(mx, my - mh); await page.waitForTimeout(200);
        await page.mouse.click(mx + 2, my + mh); await page.waitForTimeout(200);
        await page.mouse.click(mx + 2, my + mh); await page.waitForTimeout(500);
        let e = await estado();
        afirmar.igual(e.rascunho, ['MultiPolygon3:Gleba:G1', 'Polygon:Gleba:G1'], 'a original continua com três partes (o maior pedaço no lugar da do meio); o outro pedaço vira polígono com os atributos');
        afirmar.ok(e.ferramenta === 'selecionar' && /Dividido em 2 pedaços: [\d,]+ ha; [\d,]+ ha\. O maior pedaço ficou na feição original, com as 2 partes não atravessadas\./.test(await toast()), 'aviso da divisão: ' + await toast());
        await page.click('#ferr-desfazer'); await page.waitForTimeout(300);
        afirmar.igual((await estado()).rascunho, ['MultiPolygon3:Gleba:G1'], 'desfazer volta o multipolígono');

        // Separar: a parte tocada vira feição; segue na original até ela ficar simples
        p = await partes();
        await tocar(p[1]);
        await page.click('#ferr-separar');
        await page.waitForTimeout(200);
        afirmar.ok(/Toque na parte a separar/.test(await toast()), 'dica do Separar: ' + await toast());
        await tocar(p[1]);
        e = await estado();
        afirmar.igual(e.rascunho, ['MultiPolygon2:Gleba:G1', 'Polygon:Gleba:G1'], 'a parte do meio vira uma feição com os mesmos atributos, logo depois da original');
        afirmar.ok(e.ferramenta === 'separar' && /A original ficou com 2 partes/.test(await toast()), 'a ferramenta continua na original: ' + await toast());
        await tocar(p[2]);
        e = await estado();
        afirmar.igual(e.rascunho, ['Polygon:Gleba:G1', 'Polygon:Gleba:G1', 'Polygon:Gleba:G1'], 'separada a última: três polígonos');
        afirmar.ok(e.ferramenta === 'selecionar' && /voltou a ser uma feição simples/.test(await toast()) && !(await ativo('ferr-separar')), 'volta a Selecionar, com a parte separada (simples) selecionada: Separar inativo');
        await page.click('#ferr-desfazer'); await page.waitForTimeout(300);
        await page.click('#ferr-desfazer'); await page.waitForTimeout(300);
        afirmar.igual((await estado()).rascunho, ['MultiPolygon3:Gleba:G1'], 'desfazer duas vezes junta de novo');
        await page.click('#ferr-refazer'); await page.waitForTimeout(300);
        afirmar.igual((await estado()).rascunho, ['MultiPolygon2:Gleba:G1', 'Polygon:Gleba:G1'], 'refazer a separação');
        await page.click('#ferr-salvar'); await page.waitForTimeout(300);

        // multilinha: Dividir parte só a linha cruzada
        await tocarFerramenta(page, 'editar');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        await page.setInputFiles('#camadas-arquivo', RIOS);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); const c = state.camadas.find(x => x.nome === 'rios'); bus.emit('pedir-edicao', c.id); });
        await page.waitForSelector('.camada-em-edicao');
        await page.click('#mapa-ajustar');
        await page.waitForTimeout(500);
        await ligarSelecionar(page);
        // a multilinha num só caminho: a parte de baixo (-15,80) fica na base do retângulo dele
        const linhas = await page.evaluate(() => [...__formas('multiplas')].map(p => p.getBoundingClientRect()));
        afirmar.igual(linhas.length, 1, 'a multilinha aparece (um caminho)');
        const [lx, ly, lw] = [linhas[0].x, linhas[0].bottom, linhas[0].width];
        await tocar([lx + lw / 2, ly]);
        afirmar.ok(await ativo('ferr-dividir') && await ativo('ferr-separar'), 'multilinha selecionada: Dividir e Separar ativos');
        await page.click('#ferr-dividir');
        await page.mouse.click(lx + lw / 3, ly - 30); await page.waitForTimeout(200);
        await page.mouse.click(lx + lw / 3 + 2, ly + 30); await page.waitForTimeout(200);
        await page.mouse.click(lx + lw / 3 + 2, ly + 30); await page.waitForTimeout(500);
        e = await estado();
        afirmar.igual(e.rascunho, ['MultiLineString2:Rio:', 'LineString:Rio:'], 'a linha cruzada se parte: o pedaço maior fica na multilinha, com a outra linha; o menor sai');
        afirmar.ok(/Dividido em 2 pedaços: .*m.*; .*m.*\. O maior pedaço ficou na feição original, com a parte não atravessada\./.test(await toast()), 'aviso com o comprimento: ' + await toast());
        await page.click('#ferr-desfazer'); await page.waitForTimeout(300);
        afirmar.igual((await estado()).rascunho, ['MultiLineString2:Rio:'], 'desfazer volta a multilinha');

        // o caso relatado: multipolígono de duas partes, selecionado tocando a parte a cortar (explodida no desenho)
        await tocarFerramenta(page, 'editar');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        await page.setInputFiles('#camadas-arquivo', DUPLA);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 3);
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); const c = state.camadas.find(x => x.nome === 'dupla'); bus.emit('pedir-edicao', c.id); });
        await page.waitForSelector('.camada-em-edicao');
        await page.click('#mapa-ajustar');
        await page.waitForTimeout(500);
        await ligarSelecionar(page);
        const caminho = await page.evaluate(() => { const r = __formas('multiplas')[0].getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
        const bx = caminho.x + caminho.w * 0.8, by = caminho.y + caminho.h / 2;   // centro da parte da direita
        await tocar([bx, by]);
        afirmar.ok(await ativo('ferr-dividir') && await page.evaluate(() => __formas('multiplas').length) === 0,
            'multipolígono selecionado pela parte a cortar: as partes estão no desenho (explodidas) e Dividir ativo');
        const antes = await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.rascunho[0].geometry.coordinates[0]);
        await page.click('#ferr-dividir');
        await page.waitForTimeout(200);
        // corte vertical a 1/4 da parte da direita: pedaços de 1/4 e 3/4
        const cx = caminho.x + caminho.w * (0.6 + 0.4 / 4);
        await page.mouse.click(cx, by - caminho.h * 0.7); await page.waitForTimeout(200);
        await page.mouse.click(cx + 1, by + caminho.h * 0.7); await page.waitForTimeout(200);
        await page.mouse.click(cx + 1, by + caminho.h * 0.7); await page.waitForTimeout(500);
        e = await estado();
        afirmar.igual(e.rascunho, ['MultiPolygon2:Dupla:D1', 'Polygon:Dupla:D1'], 'o multipolígono continua (a parte intacta e o maior pedaço); só o pedaço menor vira feição');
        const depois = await page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); const { medir } = await import('./js/nucleo/geo/feicoes.js');
            const [o, n] = state.rascunho; const parte = (c) => medir({ type: 'Polygon', coordinates: c }).areaM2;
            return { intacta: o.geometry.coordinates[0], fica: parte(o.geometry.coordinates[1]), sai: medir(n.geometry).areaM2 }; });
        afirmar.igual(depois.intacta, antes, 'a parte não atravessada fica igual, na mesma posição');
        afirmar.ok(depois.fica > depois.sai * 2, `fica o pedaço maior (${Math.round(depois.fica)} m² contra ${Math.round(depois.sai)} m²)`);
        afirmar.ok(/O maior pedaço ficou na feição original, com a parte não atravessada\./.test(await toast()), 'aviso: ' + await toast());
        await page.click('#ferr-salvar'); await page.waitForTimeout(300);
        const gravada = await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas.find(x => x.nome === 'dupla').feicoes.map(f => f.geometry.type + (f.geometry.coordinates.length)));
        afirmar.igual(gravada, ['MultiPolygon2', 'Polygon1'], 'Salvar grava o multipolígono de duas partes e o pedaço');
        afirmar.igual(erros, [], 'sem erros no console');
        await page.close();

        const { page: p2, erros: e2 } = await abrirMapa(ctx, 375, 740);
        const cabe = await p2.evaluate(() => { const c = document.getElementById('caixa-rolagem'), r = document.getElementById('caixa-ferramentas').getBoundingClientRect(), m = document.getElementById('mapa').getBoundingClientRect();
            const bs = [...c.querySelectorAll('.botao-ferramenta')].filter(b => b.checkVisibility({ visibilityProperty: true })).map(b => b.getBoundingClientRect());
            const z = document.querySelector('.mapa-flutuante').getBoundingClientRect();
            const sobre = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
            return { rola: c.scrollHeight > c.clientHeight, dentro: r.top >= m.top && r.bottom <= m.bottom, zoom: sobre(r, z), botoes: bs.every(b => b.bottom <= r.bottom + 0.5 && b.height > 20) }; });
        afirmar.igual(cabe, { rola: false, dentro: true, zoom: false, botoes: true }, '375×740: a caixa cabe no mapa, sem rolar e sem cobrir a barra de zoom');
        afirmar.igual(e2, [], 'sem erros no console (tela pequena)');
        await p2.close();
    }
};

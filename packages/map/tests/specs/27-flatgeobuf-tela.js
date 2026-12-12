/* FlatGeobuf como camada de consulta (Chromium): Carregar camadas aceita o .fgb (fixtures/car.fgb, 400 quadrados em
 * Brasília; ver o spec 26); a lista mostra o total do arquivo; só as feições da área visível são lidas e desenhadas, de novo
 * ao mover o mapa; o Editar fica inativo com a dica "Apenas consulta" (mesmo sem Habilitar dicas), também na tabela; a
 * tabela tem as feições da área; a pesquisa procura no arquivo inteiro só com Enter e o resultado, fora da área, vira a feição
 * escolhida, com o mapa nela; volta ao recarregar (o arquivo guardado no aparelho); o arquivo sem índice espacial é recusado;
 * remover apaga o arquivo guardado. */
const path = require('path');
const { afirmar, aba } = require('../lib');
const { abrirMapa } = require('./01-carga');

const FIX = path.join(__dirname, '..', 'fixtures');

module.exports = {
    nome: 'FlatGeobuf: camada de consulta, só a área visível, Editar inativo ("Apenas consulta"), pesquisa no arquivo inteiro, recarregar, remover',
    async run(ctx) {
        const gancho = (p) => p.addInitScript(() => {
            let l;
            Object.defineProperty(window, 'L', { configurable: true, get: () => l, set: (v) => { l = v; if (v && v.Map) v.Map.addInitHook(function () { window.__mapaTeste = this; }); } });
        });
        const { page, erros } = await abrirMapa(ctx, 1400, 850, { antes: gancho });
        await page.route(/tile\.openstreetmap\.org/, r => r.abort());
        const estado = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const c = state.camadas[0], a = state.feicaoAtual;
            return c ? { n: c.feicoes.length, desenhadas: document.querySelectorAll(`.leaflet-camada-${c.id}-pane path`).length, total: c.consulta && c.consulta.total,
                atual: a && a.camada === c.id && c.feicoes[a.chave] ? c.feicoes[a.chave].properties.cod_imovel : null } : null;
        });
        const irPara = async (lat, lon, z) => {
            await page.evaluate(([lat, lon, z]) => window.__mapaTeste.setView([lat, lon], z, { animate: false }), [lat, lon, z]);
            await page.waitForTimeout(600);
        };
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);

        // sem índice espacial: recusado, nenhuma camada
        await page.setInputFiles('#camadas-arquivo', path.join(FIX, 'car-sem-indice.fgb'));
        await page.waitForTimeout(800);
        afirmar.ok(/índice espacial/.test(await toast()) && (await estado()) === null, 'FlatGeobuf sem índice espacial: recusado com o motivo');

        // carregar: enquadra o arquivo inteiro (as 400 na tela)
        await page.setInputFiles('#camadas-arquivo', path.join(FIX, 'car.fgb'));
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await page.waitForFunction(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas[0].feicoes.length > 0);
        await page.waitForTimeout(600);
        afirmar.ok(/Polígono · 400 feições/.test(await page.innerText('.camada-item')), 'a lista mostra o total do arquivo: ' + await page.innerText('.camada-item'));
        let e = await estado();
        afirmar.ok(e.n === 400 && e.desenhadas === 400, 'enquadrada no arquivo: as 400 lidas e desenhadas: ' + JSON.stringify(e));

        // aproximar: só as da área visível; mover: troca pelas da área nova
        await irPara(-15.7955, -47.8955, 16);
        e = await estado();
        afirmar.ok(e.n > 0 && e.n < 20 && e.desenhadas === e.n, 'zoom 16 no canto sudoeste: só as da área: ' + JSON.stringify(e));
        const antes = await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas[0].feicoes.map(f => f.properties.cod_imovel).sort().join());
        await irPara(-15.6055, -47.7055, 16);
        const depois = await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas[0].feicoes.map(f => f.properties.cod_imovel));
        afirmar.ok(depois.length > 0 && depois.includes('DF-0400') && depois.sort().join() !== antes, 'mover o mapa lê as feições da área nova: ' + depois.join());

        // Editar inativo, com a dica "Apenas consulta" (sem Habilitar dicas)
        const editar = await page.evaluate(() => { const b = document.getElementById('ferr-editar'); return { inativo: b.disabled, titulo: b.title, sempre: b.hasAttribute('data-dica-sempre') }; });
        afirmar.igual(editar, { inativo: true, titulo: 'Apenas consulta', sempre: true }, 'Editar inativo, dica "Apenas consulta"');
        await page.hover('#ferr-editar');
        await page.waitForTimeout(600);
        const dica = await page.evaluate(() => { const d = document.querySelector('.dica-tooltip'); return d && !d.hidden ? d.innerText : null; });
        afirmar.igual(dica, 'Apenas consulta', 'passar o mouse no Editar mostra a dica');
        await page.mouse.move(700, 400);

        // tabela: as feições da área; o Editar da tabela também inativo
        await aba(page, 'tabela');
        await page.waitForTimeout(300);
        const tab = await page.evaluate(() => ({ linhas: document.querySelectorAll('#tabela-corpo tr').length, editar: document.getElementById('tabela-editar').disabled, titulo: document.getElementById('tabela-editar').title }));
        afirmar.igual(tab, { linhas: depois.length, editar: true, titulo: 'Apenas consulta' }, 'tabela com as feições da área; Editar inativo');

        // pesquisa: no arquivo inteiro, só com Enter; o resultado (fora da área) vira a feição escolhida, com o mapa nela
        await page.click('#pesquisa-nome');
        await page.fill('#pesquisa-campo', 'DF-0001');
        await page.waitForTimeout(400);
        const resumo = () => page.evaluate(() => (document.querySelector('#pesquisa-resultados:not([hidden]) .pesquisa-resumo') || {}).textContent || '');
        afirmar.ok(/Enter/.test(await resumo()), 'ao digitar, a lista diz para pesquisar com Enter: ' + await resumo());
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelectorAll('#pesquisa-resultados .pesquisa-item').length > 0);
        const itens = await page.evaluate(() => [...document.querySelectorAll('#pesquisa-resultados .pesquisa-item')].map(b => b.innerText.replace(/\s+/g, ' ')));
        afirmar.ok(itens.length === 1 && /DF-0001/.test(itens[0]) && (await resumo()) === '1 feição', 'achou no arquivo inteiro: ' + JSON.stringify(itens));
        await page.keyboard.press('Enter');
        await page.waitForTimeout(900);
        e = await estado();
        const centro = await page.evaluate(() => { const c = window.__mapaTeste.getCenter(); return [c.lat, c.lng]; });
        afirmar.ok(e.atual === 'DF-0001' && Math.abs(centro[0] + 15.7955) < 0.01 && Math.abs(centro[1] + 47.8955) < 0.01, 'a feição achada fica escolhida e o mapa vai até ela: ' + JSON.stringify([e, centro]));
        afirmar.ok(/DF-0001/.test(await page.innerText('#identificar')), 'Identificar mostra a feição achada');
        await irPara(-15.7, -47.8, 16);
        afirmar.igual((await estado()).atual, 'DF-0001', 'a feição escolhida continua escolhida ao mover o mapa');

        // recarregar: o arquivo guardado abre de novo
        await page.reload();
        await page.waitForFunction(() => !!window.__mapaTeste && document.querySelectorAll('.camada-item').length === 1);
        await irPara(-15.7, -47.8, 15);
        await page.waitForFunction(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas[0].feicoes.length > 0, null, { timeout: 5000 });
        e = await estado();
        afirmar.ok(e.n > 0 && e.desenhadas === e.n, 'depois de recarregar, a camada lê o arquivo guardado: ' + JSON.stringify(e));

        // remover: apaga o arquivo guardado
        const id = await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas[0].consulta.arquivo);
        await aba(page, 'camadas');
        await page.click('.camada-item .queue-item-remove');
        await page.click('.pergunta-dialog[open] .br-button.primary');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 0);
        await page.waitForTimeout(300);
        afirmar.ok(await page.evaluate(async (id) => !(await (await import('./js/persistencia/arquivos.js')).lerArquivo(id)), id), 'remover apaga o arquivo guardado');
        afirmar.semErros(erros);
        await page.close();
    },
};

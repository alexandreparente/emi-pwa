/* Filtro da tabela de atributos (Chromium): o botão Filtro abre a janela (switch inativo sem regras); a primeira regra liga
 * o filtro: a tabela e o mapa ficam só com as que passam, a tabela diz "N de M feições", a lista "· N de M feições ·
 * filtrada" e o botão fica azul, com a dica "Filtro ligado: N regras"; E e OU na ordem; desligar mostra todas e guarda as
 * regras; apagar a última regra desliga e inativa o switch; o filtro volta ao recarregar; em edição o botão fica inativo, o
 * filtro continua e a feição mudada que não passa sai do mapa ao salvar, com aviso, sem sair da camada. */
const { afirmar, esperarAte, aba, escolher, mapaPronto, salvarEdicao } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quadrado = (x, y) => ({ type: 'Polygon', coordinates: [[[x, y], [x + 0.001, y], [x + 0.001, y + 0.001], [x, y + 0.001], [x, y]]] });
const DADOS = [['São Paulo', 10], ['Santos', 60], ['são josé', 30], ['Campinas', 100], ['Sorocaba', 5]];
const GEOJSON = JSON.stringify({ type: 'FeatureCollection', features: DADOS.map(([municipio, hectares], i) => ({ type: 'Feature', properties: { municipio, hectares }, geometry: quadrado(-47.9 + i * 0.002, -15.8) })) });

module.exports = {
    nome: 'Filtro: janela, regras E e OU, tabela, mapa, lista, botão azul, desligar, lixeira, recarregar, edição (aviso ao salvar)',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        await page.route(/tile\.openstreetmap\.org/, r => r.abort());
        const estado = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const c = state.camadas[0], b = document.getElementById('tabela-filtro');
            return { linhas: [...document.querySelectorAll('#tabela-corpo .tabela-linha')].length, mapa: __formas(`camada-${c.id}`).length,
                resumo: document.getElementById('tabela-pagina').innerText, lista: document.querySelector('.camada-item[data-camada] .queue-item-name').parentElement.innerText,
                azul: b.classList.contains('ativa'), dica: b.title, inativo: b.disabled, total: c.feicoes.length };
        });
        const janela = () => page.evaluate(() => ({ ligado: document.getElementById('filtro-ligado').checked, inativo: document.getElementById('filtro-ligado').disabled,
            regras: [...document.querySelectorAll('#filtro-lista .queue-item')].map(r => r.innerText.trim().replace(/\s+/g, ' ')) }));
        const regra = async (coluna, r, valor, ou = false) => {
            await escolher(page, 'filtro-coluna', coluna);
            await escolher(page, 'filtro-regra', r);
            if (valor !== null) await page.fill('#filtro-valor', valor);
            await page.evaluate((v) => { document.getElementById('filtro-ou').checked = v; }, ou);
            await page.click('#filtro-adicionar');
            await page.waitForTimeout(150);
        };

        await page.setInputFiles('#camadas-arquivo', { name: 'imoveis.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(GEOJSON) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.click('.camada-item[data-camada] .queue-item-name');
        await aba(page, 'tabela');
        let e = await estado();
        afirmar.ok(e.linhas === 5 && e.mapa === 5 && !e.azul && e.dica === 'Filtro' && !/filtrada/.test(e.lista), 'sem filtro: todas: ' + JSON.stringify(e));

        // janela: sem regras, o switch fica desligado e inativo; a regra "vazio" não pede valor
        await page.click('#tabela-filtro');
        await page.waitForSelector('#filtro-dialog[open]');
        afirmar.igual(await janela(), { ligado: false, inativo: true, regras: [] }, 'sem regras: switch desligado e inativo');
        await escolher(page, 'filtro-coluna', 'municipio');
        await escolher(page, 'filtro-regra', 'vazio');
        afirmar.ok(await page.isDisabled('#filtro-valor'), '"vazio" sem valor');
        await escolher(page, 'filtro-regra', 'contem');
        await page.click('#filtro-adicionar');
        afirmar.ok(/valor/i.test(await page.innerText('#filtro-erro')), 'sem valor: o motivo na janela');

        // a primeira regra liga o filtro
        await regra('municipio', 'contem', 'SAO');
        afirmar.igual(await janela(), { ligado: true, inativo: false, regras: ['municipio contém SAO'] }, 'a primeira regra liga o filtro');
        e = await estado();
        afirmar.ok(e.linhas === 2 && e.mapa === 2 && e.total === 5, 'tabela e mapa só com as que passam: ' + JSON.stringify(e));
        afirmar.ok(/2 de 5 feições/.test(e.resumo) && /Polígono · 2 de 5 feições · filtrada/.test(e.lista), 'resumo da tabela e da lista: ' + JSON.stringify(e));
        afirmar.ok(e.azul && e.dica === 'Filtro ligado: 1 regra', 'botão azul, com a dica: ' + JSON.stringify(e));

        // E e OU, na ordem: (contém sao E hectares > 20) OU hectares ≥ 100
        await regra('hectares', 'gt', '20');
        afirmar.igual((await estado()).linhas, 1, 'E: são josé');
        await regra('hectares', 'ge', '100', true);
        afirmar.igual((await janela()).regras, ['municipio contém SAO', 'E hectares > 20', 'OU hectares ≥ 100'], 'regras na ordem, com a condição');
        e = await estado();
        afirmar.ok(e.linhas === 2 && e.mapa === 2 && e.dica === 'Filtro ligado: 3 regras', 'OU: são josé e Campinas: ' + JSON.stringify(e));
        afirmar.igual(await page.innerText('#filtro-contagem'), 'Regras (3)', 'contador da lista');

        // setas: a regra muda de lugar com a condição; a primeira não sobe, a última não desce
        afirmar.ok(await page.evaluate(() => { const its = document.querySelectorAll('#filtro-lista .queue-item');
            return its[0].querySelector('.queue-item-ordem').classList.contains('is-desabilitado') && its[2].querySelectorAll('.queue-item-ordem')[1].classList.contains('is-desabilitado'); }), 'Subir inativo na primeira, Descer na última');
        await page.click('#filtro-lista .queue-item:nth-child(3) .queue-item-ordem[title="Subir"]');
        afirmar.igual((await janela()).regras, ['municipio contém SAO', 'OU hectares ≥ 100', 'E hectares > 20'], 'Subir: a OU vai para o meio');
        afirmar.igual(await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas[0].filtro.regras.map(r => r.regra + ':' + r.condicao)),
            ['contem:e', 'ge:ou', 'gt:e'], 'a nova ordem vai para a camada');
        await page.click('#filtro-lista .queue-item:nth-child(2) .queue-item-ordem[title="Descer"]');
        afirmar.igual((await janela()).regras, ['municipio contém SAO', 'E hectares > 20', 'OU hectares ≥ 100'], 'Descer: volta à ordem');

        // desligar: todas, regras guardadas, dica "Filtro desligado"
        await page.click('label[for="filtro-ligado"]');
        await page.waitForTimeout(150);
        e = await estado();
        afirmar.ok(e.linhas === 5 && e.mapa === 5 && !e.azul && e.dica === 'Filtro desligado' && !/filtrada/.test(e.lista) && (await janela()).regras.length === 3, 'desligado: todas, regras guardadas: ' + JSON.stringify(e));
        await page.click('label[for="filtro-ligado"]');
        await page.waitForTimeout(150);
        afirmar.igual((await estado()).linhas, 2, 'ligado de novo');

        // lixeira: a última regra apagada desliga e inativa o switch
        await page.click('#filtro-lista .queue-item:nth-child(3) .queue-item-remove');
        afirmar.igual((await janela()).regras, ['municipio contém SAO', 'E hectares > 20'], 'lixeira apaga a regra');
        await page.click('#filtro-lista .queue-item:nth-child(2) .queue-item-remove');
        await page.click('#filtro-lista .queue-item:nth-child(1) .queue-item-remove');
        afirmar.igual(await janela(), { ligado: false, inativo: true, regras: [] }, 'sem regras: desligado e inativo');
        afirmar.igual((await estado()).linhas, 5, 'sem regras: todas');

        // filtro com a camada guardado: volta ao recarregar
        await regra('hectares', 'lt', '50');
        await page.click('#filtro-dialog [data-fechar].br-button.primary');
        await page.waitForTimeout(400);
        await page.reload();
        await mapaPronto(page);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.click('.camada-item[data-camada] .queue-item-name');
        await aba(page, 'tabela');
        await page.waitForTimeout(300);
        e = await estado();
        afirmar.ok(e.linhas === 3 && e.mapa === 3 && e.azul && /3 de 5 feições/.test(e.resumo), 'o filtro volta ao recarregar: ' + JSON.stringify(e));

        // edição: o filtro continua, o botão fica inativo; a feição que deixa de passar sai do mapa ao salvar, com aviso
        await page.click('#tabela-editar');
        await esperarAte(page, async () => !!(await import('./js/nucleo/aplicativo-estado.js')).state.editando);
        e = await estado();
        afirmar.ok(e.linhas === 3 && e.inativo && e.dica === 'Termine a edição para mudar o filtro' && /3 de 5 feições/.test(e.resumo), 'em edição: 3 no desenho, botão inativo: ' + JSON.stringify(e));
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); bus.emit('atributos', state.rascunho[0].id, { hectares: 80 }); });
        afirmar.igual((await estado()).linhas, 3, 'mudada e ainda não salva: continua na tabela');
        await salvarEdicao(page);
        await page.waitForTimeout(400);
        const aviso = await page.evaluate(() => document.getElementById('toast').innerText);
        afirmar.ok(/não passa no filtro/.test(aviso), 'aviso ao salvar: ' + aviso);
        e = await estado();
        afirmar.ok(e.linhas === 2 && /2 de 5 feições/.test(e.resumo), 'saiu do desenho e da tabela: ' + JSON.stringify(e));
        const camada = await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas[0].feicoes.map(f => `${f.properties.municipio}:${f.properties.hectares}`));
        afirmar.igual(camada, ['São Paulo:80', 'Santos:60', 'são josé:30', 'Campinas:100', 'Sorocaba:5'], 'a camada tem as 5, na ordem, com a mudança');
        await page.click('#tabela-editar');
        await page.waitForTimeout(300);
        e = await estado();
        afirmar.ok(e.linhas === 2 && e.mapa === 2 && !e.inativo, 'fim da edição: as 2 que passam: ' + JSON.stringify(e));
        afirmar.semErros(erros);
    },
};

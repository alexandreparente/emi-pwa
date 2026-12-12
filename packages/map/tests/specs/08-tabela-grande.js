/* Tabela de atributos de uma camada grande (Chromium): 5000 polígonos carregados de GeoJSON. Fechada, nada é montado; aberta,
 * só a página de 100 linhas; escolher uma linha da página não troca linhas; escolher uma feição de outra página monta só
 * aquela página; selecionar outra camada na lista e mexer em outra camada não refazem a tabela. Conta as linhas postas no
 * corpo da tabela (MutationObserver) e o tempo de abertura. */
const fs = require('fs'), os = require('os'), path = require('path');
const { afirmar, aba } = require('../lib');
const { abrirMapa } = require('./01-carga');

const N = 5000;

function grade() {
    const lado = Math.ceil(Math.sqrt(N)), d = 0.001, features = [];
    for (let i = 0; i < N; i++) {
        const x = -35 + (i % lado) * d * 1.5, y = -7 + Math.floor(i / lado) * d * 1.5;
        features.push({ type: 'Feature', properties: { name: `Lote ${i + 1}` }, geometry: { type: 'Polygon', coordinates: [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]] } });
    }
    return JSON.stringify({ type: 'FeatureCollection', features });
}

module.exports = {
    nome: `Tabela grande: ${N} feições em páginas de 100, sem refazer a tabela ao escolher, ao trocar de camada ou ao mexer em outra`,
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emimap-'));
        const grande = path.join(dir, 'grade.geojson'), pequena = path.join(dir, 'outra.geojson');
        fs.writeFileSync(grande, grade());
        fs.writeFileSync(pequena, JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'P' }, geometry: { type: 'Point', coordinates: [-34.9, -7.1] } }] }));
        await page.setInputFiles('#camadas-arquivo', grande);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1, null, { timeout: 60000 });
        await page.setInputFiles('#camadas-arquivo', pequena);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        afirmar.ok(await page.evaluate(() => !document.querySelector('#tabela-corpo tr')), 'fechada, nenhuma linha montada');

        // conta as linhas postas no corpo da tabela
        await page.evaluate(() => {
            window.linhasPostas = 0;
            new MutationObserver(ms => ms.forEach(m => { window.linhasPostas += [...m.addedNodes].filter(n => n.nodeName === 'TR').length; }))
                .observe(document.getElementById('tabela-corpo'), { childList: true });
        });
        const postas = () => page.evaluate(() => { const n = window.linhasPostas; window.linhasPostas = 0; return n; });
        const estado = () => page.evaluate(() => ({ titulo: document.getElementById('tabela-titulo').innerText, pagina: document.getElementById('tabela-pagina').innerText,
            linhas: document.querySelectorAll('#tabela-corpo .tabela-linha').length, atual: (document.querySelector('#tabela-corpo .is-atual .col-numero') || {}).innerText || null }));

        await page.click('.camada-item:has-text("grade") .queue-item-name');
        const t0 = Date.now();
        await aba(page, 'tabela');
        await page.waitForSelector('#tabela-corpo .tabela-linha');
        const ms = Date.now() - t0;
        let e = await estado();
        afirmar.ok(e.titulo === 'Tabela: grade' && e.linhas === 100 && e.pagina === '1–100 de 5.000', 'abre só a primeira página: ' + JSON.stringify(e));
        afirmar.igual(await postas(), 100, 'abrir põe 100 linhas');
        afirmar.ok(ms < 3000, `abertura em ${ms} ms`);

        // o card 1 ocupa a altura da barra e a tabela fica com o resto, rolando só dentro dela; acompanha o tamanho da tela
        const alturas = () => page.evaluate(() => {
            const s = document.querySelector('.sidebar-content'), c = document.querySelector('.card-camadas').getBoundingClientRect();
            const cs = getComputedStyle(s), util = s.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
            return { sobra: Math.round(util - c.height), barraRola: s.scrollHeight > s.clientHeight, tabela: document.getElementById('tabela-quadro').clientHeight };
        });
        const alta = await alturas();
        afirmar.ok(Math.abs(alta.sobra) <= 1 && !alta.barraRola && alta.tabela > 200,   // a linha dos botões Tabela e Identificar fica sempre à mostra
            'card 1 na altura toda, tabela com o resto: ' + JSON.stringify(alta));
        await page.setViewportSize({ width: 1400, height: 650 });
        await page.waitForTimeout(200);
        const baixa = await alturas();
        afirmar.ok(Math.abs(baixa.sobra) <= 1 && !baixa.barraRola && baixa.tabela < alta.tabela - 150, 'a tabela acompanha a altura da tela: ' + JSON.stringify(baixa));
        await page.setViewportSize({ width: 1400, height: 850 });
        afirmar.ok(/^\d+,\d+ ha$/.test(await page.innerText('#tabela-corpo .tabela-linha .col-calculada')), 'medidas na página');

        // escolher uma linha da página: nada é refeito
        await page.click('#tabela-corpo .tabela-linha:nth-child(3) .col-numero');
        e = await estado();
        afirmar.ok(e.atual === '3', 'linha 3 escolhida');
        afirmar.igual(await postas(), 0, 'escolher uma linha da página não troca linhas');

        // feição escolhida no mapa, em outra página: monta só aquela página e marca a linha
        await page.evaluate(async () => {
            const { bus, state } = await import('./js/nucleo/aplicativo-estado.js');
            state.feicaoAtual = { camada: state.camadas.find(c => c.nome === 'grade').id, chave: 4321 };
            bus.emit('feicao-atual', state.feicaoAtual);
        });
        e = await estado();
        afirmar.ok(e.pagina === '4.301–4.400 de 5.000' && e.atual === '4322', 'vai à página da feição escolhida: ' + JSON.stringify(e));
        afirmar.igual(await postas(), 100, 'outra página: só as 100 linhas dela');
        await page.click('#tabela-proxima');
        afirmar.igual((await estado()).pagina, '4.401–4.500 de 5.000', 'próxima página');
        afirmar.igual(await postas(), 100, 'próxima página: 100 linhas');

        // mexer em outra camada sem selecioná-la (na aba Camadas) não refaz a tabela
        await aba(page, 'camadas');
        await page.click('.camada-item:has-text("outra") button[aria-label="Ocultar"]');
        await page.waitForTimeout(300);
        e = await estado();
        afirmar.ok(e.titulo === 'Tabela: grade' && e.linhas === 100, 'a tabela continua na camada selecionada');
        afirmar.igual(await postas(), 0, 'mexer em outra camada não troca linhas');
        // com a tabela ligada, ela segue a camada selecionada na lista; a aba Tabela a mostra
        await page.click('.camada-item:has-text("outra") .queue-item-name');
        await page.waitForFunction(() => document.getElementById('tabela-titulo').innerText === 'Tabela: outra');
        await aba(page, 'tabela');
        afirmar.ok((await estado()).linhas === 1 && await page.isVisible('#tabela') && await page.evaluate(() => document.querySelector('.painel-aba[data-parte="tabela"]').classList.contains('ativa')), 'tabela da outra camada, aba Tabela ligada (azul cheio)');

        // aba Camadas: a tabela fica oculta e a lista à mostra
        await aba(page, 'camadas');
        afirmar.ok(await page.isHidden('#tabela') && await page.isVisible('.card-camadas .queue-container') && await page.evaluate(() => document.querySelector('.painel-aba[data-parte="camadas"]').classList.contains('ativa')), 'aba Camadas: tabela oculta, lista à mostra');
        afirmar.ok(!(await page.$('#tabela-fechar')), 'sem o botão de fechar');

        // GeoPackage com colunas do arquivo e sem coluna nome: a tabela mostra as colunas, e o Nome (o rótulo) é a 1ª de texto (NM_MUN)
        await page.setInputFiles('#camadas-arquivo', path.join(__dirname, '..', 'fixtures', 'municipios.gpkg'));
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 3);
        await page.click('.camada-item:nth-child(1) .queue-item-name');
        await aba(page, 'tabela');
        await page.waitForSelector('#tabela-corpo tr');
        const t = await page.evaluate(() => ({ cab: [...document.querySelectorAll('#tabela-quadro thead th')].map(th => th.innerText.trim()).filter(Boolean),
            linha: [...document.querySelector('#tabela-corpo tr').querySelectorAll('td')].map(td => (td.querySelector('input') ? td.querySelector('input').value : td.innerText).trim()) }));
        afirmar.ok(['Nome', 'Observação', 'cd_mun', 'nm_mun', 'area_km2'].every(c => t.cab.includes(c)) && t.linha.filter(v => v === 'Barro').length === 2 && t.linha.includes('2302000'),
            'tabela do GPKG: ' + JSON.stringify(t));
        await aba(page, 'camadas');
        afirmar.semErros(erros);
        await page.close();
    }
};

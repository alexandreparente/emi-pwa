/* Configurações > Cálculos (Chromium): a aba vem logo depois de Geral; padrão = área planimétrica em Albers e comprimento
 * geodésico (o sistema geodésico só aparece no geodésico; a projeção, só no planimétrico; o Albers só na área); trocar a área para UTM (EPSG:31983) muda a tabela e a dica do
 * cabeçalho; definição inválida mostra o motivo e não grava; a escolha fica guardada ao recarregar; Restaurar padrões
 * volta aos valores de antes. */
const { afirmar, escolher, aba } = require('../lib');
const { abrirMapa } = require('./01-carga');

// quadrado de ~1 km perto de Brasília (fuso UTM 23S)
const QUADRADO = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Q' }, geometry: { type: 'Polygon',
    coordinates: [[[-47.9, -15.8], [-47.89, -15.8], [-47.89, -15.79], [-47.9, -15.79], [-47.9, -15.8]]] } }] };

module.exports = {
    nome: 'Cálculos: aba depois de Geral, padrão de antes, UTM/EPSG na tabela, definição inválida, guardada e Restaurar padrões',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        await page.setInputFiles('#camadas-arquivo', { name: 'quadrado.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(QUADRADO)) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await page.click('.camada-item:nth-child(1) .queue-item-name');
        await aba(page, 'tabela');
        await page.waitForSelector('#tabela-corpo tr');
        /** Área e perímetro da 1ª linha da tabela e as dicas dos cabeçalhos */
        const tabela = () => page.evaluate(() => {
            const ths = [...document.querySelectorAll('#tabela-quadro thead th')];
            const i = ths.findIndex(t => t.innerText.trim() === 'Área'), j = ths.findIndex(t => t.innerText.trim() === 'Perímetro');
            const tds = document.querySelectorAll('#tabela-corpo tr:first-child td');
            return { area: tds[i].innerText.trim(), perimetro: tds[j].innerText.trim(), dicaArea: ths[i].title, dicaPerimetro: ths[j].title };
        });
        const antes = await tabela();
        afirmar.ok(/Albers/.test(antes.dicaArea) && /geodésico/.test(antes.dicaPerimetro), 'dicas do padrão: ' + JSON.stringify(antes));

        const abrirAba = async () => {
            await page.click('#settings-btn');
            await page.waitForSelector('#settings-dialog[open]');
            await page.click('#settings-tab-medicoes');
        };
        await abrirAba();
        const abas = await page.$$eval('#settings-dialog [id^="settings-tab-"]', ts => ts.map(t => t.textContent.trim()));
        afirmar.igual(abas.slice(0, 4), ['Geral', 'Cálculos', 'Unidades', 'Rótulos'], 'aba Cálculos depois de Geral e Unidades depois de Cálculos');
        const vis = () => page.evaluate(() => Object.fromEntries(['area', 'comprimento'].flatMap(q => [
            [q + '-metodo', document.getElementById(`med-${q}-metodo`).value], [q + '-projecao', !document.getElementById(`med-${q}-projecao-campo`).hidden],
            [q + '-def', !document.getElementById(`med-${q}-def-campo`).hidden], [q + '-sistema', !document.getElementById(`med-${q}-sistema-campo`).hidden]])));
        afirmar.igual(await vis(), { 'area-metodo': 'plano', 'area-projecao': true, 'area-def': false, 'area-sistema': false, 'comprimento-metodo': 'elipsoidal', 'comprimento-projecao': false, 'comprimento-def': false, 'comprimento-sistema': true },
            'padrão: área planimétrica (com a projeção), comprimento geodésico (com o sistema geodésico, sem projeção)');
        const opcoes = (id) => page.evaluate((i) => [...document.getElementById(i).options].map(o => o.value + '=' + o.textContent), id);
        afirmar.igual(await opcoes('med-area-metodo'), ['elipsoidal=Geodésico / elipsoidal', 'plano=Planimétrico'], 'métodos');
        afirmar.igual(await opcoes('med-comprimento-sistema'), ['sirgas2000=SIRGAS 2000 (Geográfico), EPSG:4674', 'wgs84=WGS 84 (Geográfico), EPSG:4326', 'outro=Outro (código EPSG ou definição proj4)'], 'sistemas geodésicos');
        afirmar.igual((await opcoes('med-comprimento-projecao')).map(o => o.split('=')[0]), ['utm', 'outra'], 'comprimento sem o Albers');
        afirmar.igual((await opcoes('med-area-projecao')).map(o => o.split('=')[0]), ['albers', 'utm', 'outra'], 'área com o Albers');

        // outra projeção: inválida mostra o motivo e não grava; EPSG:31983 grava e muda a área
        await escolher(page, 'med-area-projecao', 'outra');
        afirmar.ok((await vis())['area-def'], 'campo da definição em "Outra"');
        await page.fill('#med-area-def', 'EPSG:4674');
        await page.press('#med-area-def', 'Tab');
        afirmar.ok(/geográfico/.test(await page.innerText('#med-area-msg')), 'motivo da recusa: ' + await page.innerText('#med-area-msg'));
        const guardada = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.preferencias.medicao.area);
        afirmar.igual((await guardada()).projecao, 'albers', 'definição inválida não grava');
        await page.fill('#med-area-def', 'EPSG:31983');
        await page.press('#med-area-def', 'Tab');
        afirmar.igual(await guardada(), { metodo: 'plano', sistema: 'sirgas2000', defSistema: '', projecao: 'outra', def: 'EPSG:31983' }, 'EPSG:31983 gravado');
        await page.click('#settings-close');
        await page.waitForTimeout(300);
        const utm = await tabela();
        afirmar.ok(utm.area !== antes.area && /EPSG:31983/.test(utm.dicaArea) && utm.perimetro === antes.perimetro, 'área em UTM na tabela: ' + JSON.stringify([antes, utm]));

        // geodésico com outro sistema: o projetado é recusado com o motivo; EPSG:4618 (SAD69) grava e aparece na dica
        await abrirAba();
        await escolher(page, 'med-area-metodo', 'elipsoidal');
        afirmar.ok(await page.isHidden('#med-area-defSistema-campo'), 'sem o campo do código no SIRGAS 2000');
        await escolher(page, 'med-area-sistema', 'outro');
        afirmar.ok(await page.isVisible('#med-area-defSistema-campo'), 'campo do código em "Outro"');
        await page.fill('#med-area-defSistema', 'EPSG:31983');
        await page.press('#med-area-defSistema', 'Tab');
        afirmar.ok(/sistema projetado/.test(await page.innerText('#med-area-msg')), 'motivo da recusa: ' + await page.innerText('#med-area-msg'));
        await page.fill('#med-area-defSistema', 'EPSG:4618');
        await page.press('#med-area-defSistema', 'Tab');
        const sad = await guardada();
        afirmar.igual([sad.metodo, sad.sistema, sad.defSistema, await page.innerText('#med-area-msg')], ['elipsoidal', 'outro', 'EPSG:4618', ''], 'EPSG:4618 gravado');
        await page.click('#settings-close');
        await page.waitForTimeout(300);
        afirmar.ok(/geodésico, EPSG:4618/.test((await tabela()).dicaArea), 'dica da área: ' + (await tabela()).dicaArea);
        await abrirAba();
        await page.fill('#med-area-defSistema', '');
        await escolher(page, 'med-area-sistema', 'sirgas2000');
        await escolher(page, 'med-area-metodo', 'plano');
        await page.click('#settings-close');

        // comprimento planimétrico (UTM): a projeção aparece, o sistema geodésico some; o perímetro muda
        await abrirAba();
        await escolher(page, 'med-comprimento-metodo', 'plano');
        const v = await vis();
        afirmar.ok(v['comprimento-projecao'] && !v['comprimento-sistema'], 'projeção do comprimento aparece no planimétrico (e o sistema geodésico some)');
        await page.click('#settings-close');
        await page.waitForTimeout(300);
        const plano = await tabela();
        afirmar.ok(plano.perimetro !== antes.perimetro && /UTM/.test(plano.dicaPerimetro), 'perímetro planimétrico: ' + JSON.stringify(plano));

        // guardada ao recarregar
        await page.reload();
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        afirmar.igual(await guardada(), { metodo: 'plano', sistema: 'sirgas2000', defSistema: '', projecao: 'outra', def: 'EPSG:31983' }, 'escolha guardada');
        await abrirAba();
        afirmar.ok(await page.inputValue('#med-area-def') === 'EPSG:31983' && (await vis())['area-def'], 'aba mostra a escolha guardada');

        // buffer: só a projeção (sem método); "Outra" mostra a definição; UTM grava
        const buffer = () => page.evaluate(async () => ({ guardada: (await import('./js/nucleo/aplicativo-estado.js')).state.preferencias.medicao.buffer,
            metodo: !!document.getElementById('med-buffer-metodo'), def: !document.getElementById('med-buffer-def-campo').hidden,
            opcoes: [...document.getElementById('med-buffer-projecao').options].map(o => o.textContent) }));
        let b = await buffer();
        afirmar.ok(b.guardada.projecao === 'aeqd' && !b.metodo && !b.def && b.opcoes.includes('SIRGAS 2000 / Azimutal Equidistante (centro na feição)'), 'buffer: azimutal equidistante, sem método: ' + JSON.stringify(b));
        await escolher(page, 'med-buffer-projecao', 'outra');
        afirmar.ok((await buffer()).def, 'buffer em "Outra" mostra a definição');
        await escolher(page, 'med-buffer-projecao', 'utm');
        b = await buffer();
        afirmar.ok(b.guardada.projecao === 'utm' && !b.def, 'buffer em UTM guardado: ' + JSON.stringify(b.guardada));
        afirmar.ok(await page.evaluate(() => [...document.getElementById('med-area-projecao').options].some(o => o.textContent === 'SIRGAS 2000 / Brasil Albers (EPSG:10857)')), 'nome oficial do Albers');

        // restaurar padrões: volta à tabela de antes
        await page.click('#med-restaurar');
        afirmar.igual((await buffer()).guardada, { projecao: 'aeqd', def: '' }, 'restaurar volta o buffer ao padrão');
        afirmar.igual(await vis(), { 'area-metodo': 'plano', 'area-projecao': true, 'area-def': false, 'area-sistema': false, 'comprimento-metodo': 'elipsoidal', 'comprimento-projecao': false, 'comprimento-def': false, 'comprimento-sistema': true }, 'padrões restaurados na aba');
        await page.click('#settings-close');
        await page.click('.camada-item:nth-child(1) .queue-item-name');
        await aba(page, 'tabela');   // depois de recarregar, a tabela começa desligada
        await page.waitForSelector('#tabela-corpo tr');
        afirmar.igual(await tabela(), antes, 'medidas de antes');
        afirmar.semErros(erros);
        await page.close();
    }
};

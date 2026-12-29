/* Configurações > Unidades (Chromium): Casas decimais ao lado do formato das coordenadas e das unidades da área e do
 * comprimento. Padrão: 6 em graus decimais e 2 no resto; cada formato de coordenada guarda as suas; muda a tabela na hora;
 * valor inválido volta ao guardado; a escolha fica guardada ao recarregar. */
const { afirmar, escolher, aba } = require('../lib');
const { abrirMapa } = require('./01-carga');

const QUADRADO = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Q' }, geometry: { type: 'Polygon',
    coordinates: [[[-47.9, -15.8], [-47.89, -15.8], [-47.89, -15.79], [-47.9, -15.79], [-47.9, -15.8]]] } }] };

module.exports = {
    nome: 'Unidades: casas decimais das coordenadas, da área e do comprimento (padrão, tabela, valor inválido, guardadas)',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const regras = await page.evaluate(async () => {
            const { sanearPreferencias } = await import('./js/persistencia/preferencias.js');
            const t = await import('./base/nucleo/geo/textos.js');
            return {
                padrao: sanearPreferencias({}).casas, lida: sanearPreferencias({ casas: { decimal: 4, gms: -1, area: 1.5, comprimento: '3' } }).casas,
                textos: [t.textoCoordenada(-7.1234567, -34.5), t.textoCoordenada(-7.1234567, -34.5, 'decimal', 2), t.textoCoordenada(-7.123456, -34.5, 'gms', 0),
                    t.textoArea(12345.678, 'ha', false, 4), t.textoDistancia(1234.5, 'km', 3), t.textoDistancia(1234.5, 'm', 0)],
            };
        });
        afirmar.igual(regras.padrao, { decimal: 6, gms: 2, area: 2, comprimento: 2 }, 'padrão');
        afirmar.igual(regras.lida, { decimal: 4, gms: 2, area: 2, comprimento: 2 }, 'valores estranhos voltam ao padrão');
        afirmar.igual(regras.textos, ['-7,123457°, -34,500000°', '-7,12°, -34,50°', '7°07\'24"S, 34°30\'00"W', '1,2346 ha', '1,235 km', '1.235 m'], 'textos com as casas pedidas');

        await page.setInputFiles('#camadas-arquivo', { name: 'quadrado.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(QUADRADO)) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await page.click('.camada-item:nth-child(1) .queue-item-name');
        await aba(page, 'tabela');
        await page.waitForSelector('#tabela-corpo tr');
        const medidas = () => page.evaluate(() => [...document.querySelectorAll('#tabela-corpo tr:first-child .col-calculada')].map(td => td.innerText.trim()));
        const campos = () => page.evaluate(() => ['coordenadas', 'area', 'comprimento'].map(q => document.getElementById('pref-casas-' + q).value));
        const abrirAba = async () => {
            await page.click('#settings-btn');
            await page.waitForSelector('#settings-dialog[open]');
            await page.click('#settings-tab-unidades');
        };
        const mudar = async (qual, valor) => { await page.fill('#pref-casas-' + qual, valor); await page.press('#pref-casas-' + qual, 'Tab'); };
        let m = await medidas();
        afirmar.ok(/^\d+,\d{2} ha$/.test(m[0]) && /^[\d.]+,\d{2} m$/.test(m[1]), 'tabela com 2 casas: ' + JSON.stringify(m));

        await abrirAba();
        afirmar.igual(await campos(), ['6', '2', '2'], 'campos com o padrão');
        await mudar('area', '4');
        await mudar('comprimento', '0');
        m = await medidas();
        afirmar.ok(/^\d+,\d{4} ha$/.test(m[0]) && /^[\d.]+ m$/.test(m[1]), 'a tabela muda na hora: ' + JSON.stringify(m));
        await mudar('area', '12');
        await mudar('comprimento', '');
        afirmar.igual(await campos(), ['6', '4', '0'], 'valor fora do limite ou vazio volta ao guardado');

        // coordenadas: cada formato com as suas casas
        await escolher(page, 'pref-coordenadas', 'gms');
        afirmar.igual((await campos())[0], '2', 'graus, minutos e segundos: 2 casas nos segundos');
        await mudar('coordenadas', '1');
        await escolher(page, 'pref-coordenadas', 'decimal');
        afirmar.igual((await campos())[0], '6', 'graus decimais continuam com 6');

        await page.reload();
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        await abrirAba();
        afirmar.igual(await campos(), ['6', '4', '0'], 'guardadas ao recarregar');
        afirmar.igual(await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.preferencias.casas), { decimal: 6, gms: 1, area: 4, comprimento: 0 }, 'preferência guardada');
        afirmar.semErros(erros);
        await page.close();
    }
};

/* Card 7, caixa "Seção" de cada camada: Todas e as seções do relatório; só habilitada com as imagens agrupadas por subpasta; a camada
 * de uma seção sai só no mapa dela (e no geral); a escolha vai para as definições. As fotos não têm GPS: o mapa de cada seção enquadra
 * as camadas dela. */
const { afirmar, abrir, escolher, montarZip } = require('../lib');

const kml = (lon) => Buffer.from(`<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><name>P</name><Point><coordinates>${lon},-7</coordinates></Point></Placemark></kml>`);

module.exports = {
    nome: 'Seção de cada camada: caixa com Todas e as seções, mapas, legenda e definições',
    async run(ctx) {
        const { page, erros } = await abrir(ctx);
        await page.route(u => u.hostname !== '127.0.0.1', r => r.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#fff"/></svg>' }));
        const jpeg = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d').fillRect(0, 0, 40, 40); return c.toDataURL('image/jpeg').split(',')[1]; }), 'base64');
        const zip = montarZip(['Area 1/a.jpg', 'Area 2/b.jpg', 'Area 10/c.jpg'].map(n => ({ nome: 'Campo/' + n, dados: jpeg })));
        await page.setInputFiles('#files-upload', { name: 'campo.zip', mimeType: 'application/zip', buffer: zip });
        await page.waitForFunction(() => document.querySelectorAll('#queue-list .queue-item').length === 3);
        const marcar = (id, v = true) => page.evaluate(([i, x]) => { const c = document.getElementById(i); if (c.checked !== x) c.click(); }, [id, v]);
        const caixas = () => page.evaluate(() => [...document.querySelectorAll('.camada-secao')].map(f => ({ ligada: !f.disabled && !f.querySelector('.br-input input').matches(':disabled'), valor: f.querySelector('select').value, opcoes: [...f.querySelectorAll('.br-select .br-list label')].map(l => l.textContent) })));
        // mapas do relatório: título da seção → conjuntos de dados da legenda
        const legendas = () => page.evaluate(() => [...document.querySelectorAll('#report-pages .rp-mapcap')].map(c => (c.textContent.split('Conjuntos de dados: ')[1] || '').split(', ').filter(n => /^cam/.test(n)).join('+')));
        const esperarLegendas = async (esperado, msg) => {
            for (let i = 0; i < 40 && JSON.stringify(await legendas()) !== JSON.stringify(esperado); i++) await page.waitForTimeout(150);
            afirmar.igual(await legendas(), esperado, msg);
        };

        await marcar('report-sec-maps');
        await page.setInputFiles('#kml-upload', [{ name: 'camA.kml', mimeType: 'text/xml', buffer: kml(-35) }, { name: 'camB.kml', mimeType: 'text/xml', buffer: kml(-36) }]);
        await esperarLegendas(['camA+camB'], 'sem agrupar: um mapa com todas as camadas');
        afirmar.igual(await caixas(), Array(2).fill({ ligada: false, valor: '', opcoes: ['Todas'] }), 'sem seções: caixas desabilitadas');

        await marcar('report-sections');
        await page.waitForFunction(() => !document.querySelector('.camada-secao').disabled);
        const opcoes = ['Todas', 'Area 1', 'Area 2', 'Area 10'];
        afirmar.igual(await caixas(), Array(2).fill({ ligada: true, valor: '', opcoes }), 'agrupadas: Todas e as seções, na ordem do relatório');
        await esperarLegendas(['camA+camB', 'camA+camB', 'camA+camB'], 'Todas: em todos os mapas');

        await marcar('map-overview');
        await page.click('#kml-secao-1-ds');   // pela lista do br-select, como o usuário
        await page.click('.br-item label[for="kml-secao-1-ds-2"]');
        await esperarLegendas(['camA+camB', 'camA', 'camA+camB', 'camA'], 'camB só no mapa geral e no da Area 2');
        await escolher(page, 'kml-secao-0', 'Area 1');
        await page.waitForFunction(() => /Nenhuma foto/.test((document.querySelectorAll('#report-pages .rp-mapbox')[3] || {}).textContent));
        await esperarLegendas(['camA+camB', 'camA', 'camB', ''], 'seção sem camada nem GPS: sem mapa');

        // sem agrupar, a escolha fica guardada, mas não vale
        await marcar('report-sections', false);
        await page.waitForFunction(() => document.querySelector('.camada-secao').disabled);
        afirmar.igual((await caixas()).map(c => c.valor), ['Area 1', 'Area 2'], 'escolha guardada');
        await esperarLegendas(['camA+camB', 'camA+camB'], 'relatório sem seções: todas as camadas');

        const defs = await page.evaluate(async () => (await import('./js/ui/definicoes.js')).collectSettings());
        afirmar.igual(defs.kml.map(k => k.secao), ['Area 1', 'Area 2'], 'definições: seção de cada camada');
        afirmar.ok(!Object.keys(defs.controls).some(k => /^kml-secao/.test(k)), 'as caixas não entram como controles avulsos');
        await page.click('#kml-remove', { force: true }).catch(() => page.evaluate(() => document.getElementById('kml-remove').click()));
        await page.setInputFiles('#arq-def', { name: 'd.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...defs, controls: { ...defs.controls, 'report-sections': true } })) });
        await esperarLegendas(['camA+camB', 'camA', 'camB', ''], 'definições reabertas');
        afirmar.igual((await caixas()).map(c => c.valor), ['Area 1', 'Area 2'], 'caixas depois de reabrir');
        afirmar.semErros(erros);
        await page.close();
    }
};

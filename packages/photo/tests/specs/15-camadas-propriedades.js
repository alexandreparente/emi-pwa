/* Lista de camadas de sobreposição: ocultar e mostrar, subir e descer (a de cima da lista fica por cima no mapa), propriedades (nome, padrão, medidas em
 * mm, cores do tema ou próprias) e a ida e volta pelo arquivo de definições. */
const { afirmar, abrir } = require('../lib');

const quadrado = (nome, [x, y], lado) => JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { nome }, geometry: { type: 'Polygon', coordinates: [[[x, y], [x + lado, y], [x + lado, y - lado], [x, y - lado], [x, y]]] } }] });
const PONTO = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [-34.95, -7.05] } }] });

module.exports = {
    nome: 'Camadas de sobreposição: ocultar, ordenar e propriedades, no mapa e nas definições',
    async run(ctx) {
        const { page, erros } = await abrir(ctx);
        await page.route(u => u.hostname !== '127.0.0.1', r => r.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#fff"/></svg>' }));
        const enviar = async (nome, texto, n) => {
            await page.setInputFiles('#kml-upload', { name: nome, mimeType: 'application/octet-stream', buffer: Buffer.from(texto) });
            await page.waitForFunction((k) => document.querySelectorAll('#kml-list .camada-item').length === k, n);
        };
        const nomes = () => page.evaluate(() => [...document.querySelectorAll('#kml-list .camada-titulo')].map(e => e.textContent));
        const clicar = (nome, acao) => page.evaluate(([n, a]) => [...document.querySelectorAll('#kml-list .camada-item')].find(e => e.querySelector('.camada-titulo').textContent === n).querySelector(`[data-acao=${a}]`).click(), [nome, acao]);
        /** Cor do pixel do centro do mapa, com o centro em -7.05, -34.95 */
        const centro = () => page.evaluate(async () => {
            const { overviewCanvas } = await import('./js/mapas/draw.js');
            const { canvas } = await overviewCanvas({ points: [], W: 400, H: 400, colors: { marker: { fill: '#ff0000', stroke: '#ffffff' }, overlay: { line: '#ff0000', fill: 'rgba(255, 0, 0, 0.25)' } } }, { lat: -7.05, lon: -34.95, z: 11 });
            return [...canvas.getContext('2d').getImageData(200, 200, 1, 1).data].slice(0, 3);
        });
        const perto = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 3);
        const mudar = async (nome, campos) => {
            await clicar(nome, 'editar');
            await page.waitForSelector('#camada-dialog[open]');
            await page.evaluate((c) => Object.entries(c).forEach(([id, v]) => {
                const e = document.getElementById(id);
                if (typeof v === 'boolean') e.checked = v; else e.value = v;
                ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true })));
            }), campos);
            await page.click('#camada-salvar');
            await page.waitForFunction(() => !document.getElementById('camada-dialog').open);
        };

        // o card só fica ativo com uma foto na lista; sem GPS nela, os mapas mostram as camadas
        const jpeg = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 40; return c.toDataURL('image/jpeg').split(',')[1]; });
        await page.setInputFiles('#files-upload', { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') });
        await page.waitForFunction(() => !document.getElementById('kml-upload').closest('fieldset').disabled);
        await page.evaluate(() => { const m = document.getElementById('report-sec-maps'); m.checked = true; m.dispatchEvent(new Event('change', { bubbles: true })); });
        const legenda = (texto, tem) => page.waitForFunction(([t, s]) => { const l = document.querySelector('#report-pages .rp-mapcap'); return l && l.textContent.includes(t) === s; }, [texto, tem], { timeout: 15000 });

        await enviar('a.geojson', quadrado('A', [-35, -7], .1), 1);
        await enviar('b.geojson', quadrado('B', [-35, -7], .1), 2);
        afirmar.igual(await nomes(), ['b', 'a'], 'a última carregada entra em cima');
        // cores do tema: os campos de cor ficam inativos; sem elas, valem as escolhidas
        await clicar('a', 'editar');
        afirmar.igual(await page.evaluate(() => [document.getElementById('camada-tema').checked, document.getElementById('camada-cor').disabled, document.getElementById('camada-fill').disabled]), [true, true, true], 'camada nova: cores do tema');
        await page.click('#camada-cancelar');
        await mudar('a', { 'camada-tema': false, 'camada-fill': '#00ff00', 'camada-transp': '0' });
        await mudar('b', { 'camada-tema': false, 'camada-fill': '#0000ff', 'camada-transp': '0', 'camada-nome': 'Azul' });
        afirmar.ok(perto(await centro(), [0, 0, 255]), 'a de cima da lista por cima no mapa: ' + await centro());
        await clicar('Azul', 'descer');
        afirmar.igual(await nomes(), ['a', 'Azul'], 'ordem depois de descer');
        afirmar.ok(perto(await centro(), [0, 255, 0]), 'ordem no mapa: ' + await centro());
        await legenda('Registros fotográficos, a, Azul', true);
        await clicar('a', 'visibilidade');
        await legenda('Registros fotográficos, Azul', true);
        afirmar.ok(perto(await centro(), [0, 0, 255]), 'camada oculta fora do mapa: ' + await centro());
        await mudar('Azul', { 'camada-padrao': 'tracejado' });
        afirmar.ok(perto(await centro(), [255, 255, 255]), 'somente contorno: sem preenchimento');

        // ponto: símbolo, tamanho em mm e cor
        await enviar('p.geojson', PONTO, 3);
        afirmar.ok(perto(await centro(), [255, 0, 0]), 'ponto na cor do tema: ' + await centro());
        await mudar('p', { 'camada-tema': false, 'camada-ponto': 'quadrado', 'camada-tamanho': '4', 'camada-fill': '#ff00ff', 'camada-transp-traco': '30' });
        const largura = await page.evaluate(async () => {
            const { overviewCanvas } = await import('./js/mapas/draw.js'), { larguraNaPagina } = await import('./js/mapas/controls.js');
            const { canvas } = await overviewCanvas({ points: [], W: 1000, H: 400, colors: { marker: { fill: '#ff0000', stroke: '#ffffff' }, overlay: { line: '#ff0000', fill: 'rgba(255, 0, 0, 0.25)' } } }, { lat: -7.05, lon: -34.95, z: 11 });
            const d = canvas.getContext('2d').getImageData(0, 200, 1000, 1).data;
            let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] > 200) n++;
            return n / 1000 * larguraNaPagina();
        });
        afirmar.ok(largura > 7 && largura <= 8.2, 'quadrado de raio 4 mm: ' + largura.toFixed(2) + ' mm de largura');

        // definições: nome, ordem, visibilidade e estilo vão e voltam; estilo inválido volta ao padrão
        const r = await page.evaluate(async () => {
            const { collectSettings } = await import('./js/ui/definicoes.js'), { relerCamada, kmlLayers } = await import('./js/mapas/kml.js');
            const salvo = JSON.parse(JSON.stringify(collectSettings().kml)), resumo = (l) => [l.data.name, l.visivel, l.estilo];
            return { antes: kmlLayers.map(resumo), depois: salvo.map(k => resumo(relerCamada(k))), ruim: relerCamada({ ...salvo[0], estilo: { cor: 'x', ponto: 'y', tamanho: 99, transparencia: 'z' } }).estilo };
        });
        afirmar.igual(r.depois, r.antes, 'definições');
        afirmar.igual(r.antes.map(x => [x[0], x[1]]), [['p', true], ['a', false], ['Azul', true]], 'ordem e visibilidade guardadas');
        afirmar.igual([r.ruim.cor, r.ruim.ponto, r.ruim.tamanho, r.ruim.tema], ['', 'losango', 5, true], 'estilo validado');
        afirmar.semErros(erros);
        await page.close();
    },
};

/* Separar feições sobrepostas na tela (Chromium): inativo sem polígono selecionado; com um selecionado, a ferramenta pede o
 * sobreposto; tocar nele troca os dois por três polígonos sem atributos (só do primeiro, só do segundo, comum), no lugar do
 * primeiro, com a comum selecionada e o aviso com as áreas; tocar num que não se sobrepõe é recusado; Desfazer volta os dois. */
const { afirmar, ligarSelecionar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const quadrado = (x, y, d) => ({ type: 'Polygon', coordinates: [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]] });
const GEOJSON = JSON.stringify({ type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { nome: 'A' }, geometry: quadrado(-47.9, -15.8, 0.002) },
    { type: 'Feature', properties: { nome: 'B' }, geometry: quadrado(-47.899, -15.8, 0.002) },
    { type: 'Feature', properties: { nome: 'C' }, geometry: quadrado(-47.895, -15.8, 0.001) },
] });

module.exports = {
    nome: 'Separar feições sobrepostas: inativo sem polígono, três polígonos sem atributos, comum selecionada, recusa sem sobreposição, Desfazer',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850, { dicas: true });
        await page.route(/tile\.openstreetmap\.org/, r => r.abort());
        const estado = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const a = state.feicaoAtual;
            return { rascunho: state.rascunho.map(f => `${f.geometry.type}:${f.properties.nome}`), atual: a && state.rascunho.findIndex(f => f.id === a.chave),
                inativo: document.getElementById('ferr-sobrepostas').disabled, titulo: document.getElementById('ferr-sobrepostas').title };
        });
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);
        await page.setInputFiles('#camadas-arquivo', { name: 'lotes.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(GEOJSON) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.click('.camada-item[data-camada] .queue-item-name');
        await page.click('.camada-item[data-camada] [title="Enquadrar"]');
        await page.waitForTimeout(500);
        // pontos da tela: só A, comum (A e B) e C
        const r = await page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return [...document.querySelectorAll(`.leaflet-camada-${state.camadas[0].id}-pane path`)].map(p => p.getBoundingClientRect().toJSON());
        });
        // A e B têm a mesma altura; A começa mais à esquerda; C é o menor
        const [ra, , rc] = r;
        const y = ra.y + ra.height / 2, soA = [ra.x + ra.width * 0.2, y], comum = [ra.x + ra.width * 0.75, y], soC = [rc.x + rc.width / 2, rc.y + rc.height / 2];
        const tocar = async ([x, yy]) => { await page.mouse.click(x, yy); await page.waitForTimeout(300); };

        await page.click('#ferr-editar');
        await page.waitForFunction(async () => !!(await import('./js/nucleo/aplicativo-estado.js')).state.editando);
        let e = await estado();
        afirmar.ok(e.inativo && e.titulo === 'Separar feições sobrepostas', 'sem polígono selecionado: inativo: ' + JSON.stringify(e));
        afirmar.igual(await page.evaluate(() => ['ferr-dividir', 'ferr-unir', 'ferr-separar'].map(i => document.getElementById(i).title)), ['Dividir feições', 'Mesclar feições', 'Separar feições'], 'nomes novos das ferramentas');
        await ligarSelecionar(page);
        await tocar(soA);
        afirmar.ok(!(await estado()).inativo, 'com A selecionado: ativo');

        // sem sobreposição: recusado, nada muda
        await page.click('#ferr-sobrepostas');
        await page.waitForTimeout(200);
        afirmar.ok(/Toque no polígono sobreposto/.test(await toast()), 'dica: ' + await toast());
        await tocar(soC);
        afirmar.ok(/não se sobrepõem/.test(await toast()), 'C não se sobrepõe a A: recusado: ' + await toast());
        afirmar.igual((await estado()).rascunho, ['Polygon:A', 'Polygon:B', 'Polygon:C'], 'nada muda');

        // A e B: três polígonos sem atributos, no lugar de A, a comum selecionada
        await tocar(soA);
        await page.click('#ferr-sobrepostas');
        await page.waitForTimeout(200);
        await tocar(comum);
        e = await estado();
        afirmar.igual(e.rascunho, ['Polygon:', 'Polygon:', 'Polygon:', 'Polygon:C'], 'A e B viram três polígonos sem atributos, no lugar de A');
        afirmar.igual(e.atual, 2, 'a comum fica selecionada');
        afirmar.ok(/^3 polígonos: só do primeiro [\d,]+ ha; só do segundo [\d,]+ ha; comum [\d,]+ ha\.$/.test(await toast()), 'aviso com as áreas: ' + await toast());

        // Desfazer volta os dois
        await page.click('#ferr-desfazer');
        await page.waitForTimeout(200);
        afirmar.igual((await estado()).rascunho, ['Polygon:A', 'Polygon:B', 'Polygon:C'], 'Desfazer volta A e B');
        afirmar.semErros(erros);
    },
};

const { abrir, esperarRender, escolher, afirmar } = require('../lib');

/* Bloco Dados cartográficos: abaixo do sistema do mapa (UTM, fixo), a folha diz o método usado no cálculo da área e, se a carta tem
 * linhas e o método não é o padrão, o do comprimento; nenhum modelo estoura com as duas linhas; a linha fixa de um modelo
 * criado pelo usuário até a 0.6 não aparece duas vezes. */
const MAPA = ['Universal Transverse Mercator (UTM)', 'SIRGAS 2000 / UTM zone '];
const ALBERS = 'Cálculo de Área Projeção Cônica Equivalente de Albers';

module.exports = {
    nome: 'Folha: a linha do cálculo acompanha o método, sem estourar em nenhum modelo',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        const folha = () => page.evaluate(() => document.querySelector('.rpage p.ref').innerText.split('\n').slice(1));
        const conferir = async (esperado, msg) => {
            await esperarRender(page, 300);
            const f = await folha();
            afirmar.ok(f[0] === MAPA[0] && f[1].startsWith(MAPA[1]), msg + ', sistema do mapa: ' + f);
            afirmar.igual(f.slice(2), esperado, msg);
        };
        await conferir([ALBERS], 'padrão');
        await escolher(page, 'med-comprimento-metodo', 'plano');
        await conferir([ALBERS], 'sem linhas na carta, só a área');
        await page.setInputFiles('#arquivo', { name: 'linha.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[-54, -10], [-54.01, -10.01]] } })) });
        await page.waitForFunction(() => window.__emilayout.st.arquivos.length === 2);
        await conferir([ALBERS, 'Cálculo de Comprimento Projeção UTM, SIRGAS 2000'], 'comprimento em UTM');
        await escolher(page, 'med-area-projecao', 'utm');
        await conferir(['Cálculo de Área Projeção UTM, SIRGAS 2000', 'Cálculo de Comprimento Projeção UTM, SIRGAS 2000'], 'área em UTM');
        for (const id of await page.evaluate(() => window.__emilayout.st.modelos.map(m => m.id))) {
            await escolher(page, 'modelo', id);
            await esperarRender(page, 600);
            afirmar.igual(await page.evaluate(() => document.querySelectorAll('.bk-dadosCartograficos.estouro').length), 0, 'estouro no modelo ' + id);
        }
        await escolher(page, 'med-area-metodo', 'elipsoidal');
        await escolher(page, 'med-comprimento-metodo', 'elipsoidal');
        await conferir(['Cálculo de Área Geodésico, SIRGAS 2000'], 'área geodésica; comprimento no padrão não aparece');
        await escolher(page, 'med-area-sistema', 'wgs84');
        await conferir(['Cálculo de Área Geodésico, WGS 84'], 'WGS 84');
        await escolher(page, 'med-area-sistema', 'outro');
        await page.evaluate(() => { const c = document.getElementById('med-area-defSistema'); c.value = 'EPSG:4618'; c.dispatchEvent(new Event('change', { bubbles: true })); });
        await conferir(['Cálculo de Área Geodésico, EPSG:4618'], 'outro sistema geodésico');
        await page.evaluate((l) => { window.__emilayout.st.modelo = { ...window.__emilayout.st.modelo, referencia: window.__emilayout.st.modelo.referencia + '\n' + l }; window.__emilayout.render(); }, ALBERS);
        await conferir(['Cálculo de Área Geodésico, EPSG:4618'], 'modelo com a linha fixa de antes');
        afirmar.semErros(erros);
        await page.close();
    }
};

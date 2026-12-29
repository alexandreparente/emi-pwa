const { abrir, esperarRender, afirmar, fixture } = require('../lib');

module.exports = {
    nome: 'Geometria (JSTS + Albers): área somada, ponto na superfície e aviso de mais de uma feição',
    async run(ctx) {
        // 1) aviso: mais de uma feição (e só ele)
        let { page, erros } = await abrir(ctx, { kml: 'avisos.kml' });
        await esperarRender(page, 2000);
        const avisos = await page.evaluate(() => [...document.querySelectorAll('#avisos-vetor .aviso')].map(p => p.textContent));
        const tem = (re, msg) => afirmar.ok(avisos.some(a => re.test(a)), msg + ': ' + JSON.stringify(avisos));
        tem(/tem 4 feições/, 'aviso de mais de uma feição');
        afirmar.igual(avisos.length, 1, 'só o aviso de mais de uma feição (sem verificações espaciais)');

        // 2) área = soma das feições (com a sobreposição contada em duplicidade), em Albers de área igual; confere contra o proj4 puro
        const r = await page.evaluate(async () => {
            const { analisarPoligonos } = await import('/base/nucleo/geo/geometria.js');
            const feicoes = window.__emilayout.st.arquivos[0].features;
            const a = analisarPoligonos(feicoes);
            const f = proj4('EPSG:4326', '+proj=aea +lat_1=-2 +lat_2=-22 +lat_0=-12 +lon_0=-54 +x_0=5000000 +y_0=10000000 +ellps=GRS80 +units=m +no_defs');
            const shoelace = (anel) => { const p = anel.map(([la, lo]) => f.forward([lo, la])); let s = 0; p.forEach((q, i) => { const w = p[(i + 1) % p.length]; s += q[0] * w[1] - w[0] * q[1]; }); return Math.abs(s) / 2; };
            const manual = feicoes.filter(x => x.kind === 'poly').reduce((s, x) => s + shoelace(x.rings[0]), 0);
            return { soma: a.areaM2, manual };
        });
        afirmar.perto(r.soma / r.manual, 1, 1e-9, 'área JSTS × shoelace em Albers');
        afirmar.semErros(erros);
        await page.close();

        // 3) camada de uma feição simples não gera aviso
        ({ page, erros } = await abrir(ctx, { kml: 'area.kml' }));
        await esperarRender(page, 1500);
        afirmar.igual(await page.evaluate(() => document.querySelectorAll('#avisos-vetor .aviso').length), 0, 'avisos numa camada simples');
        await page.close();

        // 5) camada com polígono inválido (contorno cruzado): avisa e não carrega
        ({ page, erros } = await abrir(ctx));
        await page.setInputFiles('#arquivo', fixture('invalido.kml'));
        await esperarRender(page, 2000);
        const inv = await page.evaluate(() => ({ linhas: document.querySelectorAll('#lista-arquivos .camada-item:not(.is-fixa)').length, erro: [...document.querySelectorAll('#avisos-vetor .aviso.erro')].map(p => p.textContent).join(' | ') }));
        afirmar.igual(inv.linhas, 0, 'camada inválida foi carregada');
        afirmar.ok(/geometria inválida: polígono 2: o contorno cruza a si mesmo \(perto de/.test(inv.erro) && /não foi carregada/.test(inv.erro), 'aviso de camada inválida: ' + inv.erro);
        await page.close();

        // 6) pontos e linhas também são validados: coordenada fora dos limites (ponto) e linha degenerada; válidos entram
        for (const [arq, re] of [['ponto-invalido.kml', /geometria inválida: ponto 2: coordenada inválida ou fora dos limites geográficos/], ['linha-invalida.kml', /geometria inválida: linha 2: poucos pontos distintos/]]) {
            ({ page, erros } = await abrir(ctx));
            await page.setInputFiles('#arquivo', fixture(arq));
            await esperarRender(page, 1500);
            const r2 = await page.evaluate(() => ({ linhas: document.querySelectorAll('#lista-arquivos .camada-item:not(.is-fixa)').length, erro: [...document.querySelectorAll('#avisos-vetor .aviso.erro')].map(p => p.textContent).join(' | ') }));
            afirmar.igual(r2.linhas, 0, arq + ' foi carregada');
            afirmar.ok(re.test(r2.erro), arq + ': ' + r2.erro);
            await page.close();
        }
        ({ page, erros } = await abrir(ctx, { kml: 'linha-ponto-validos.kml' }));
        afirmar.igual(await page.evaluate(() => document.querySelectorAll('#lista-arquivos .camada-item:not(.is-fixa)').length), 2, 'arquivo válido de linha e ponto: uma camada de cada tipo');
        await page.close();

        // 4) "centróide" = ponto na superfície: num polígono em C fica dentro da área (o centróide verdadeiro cairia fora)
        ({ page, erros } = await abrir(ctx, { kml: 'concavo.kml' }));
        await esperarRender(page, 1500);
        const dentro = await page.evaluate(async () => {
            const { pontoNoAnel } = await import('/base/nucleo/geo/geometria.js');
            const c = window.__emilayout.st.doc.centroide, anel = window.__emilayout.st.arquivos[0].features[0].rings[0];
            return pontoNoAnel([c.lon, c.lat], anel.map(([la, lo]) => [lo, la]));
        });
        afirmar.ok(dentro, 'o ponto na superfície deveria estar dentro do polígono em C');
        afirmar.semErros(erros);
        await page.close();
    }
};

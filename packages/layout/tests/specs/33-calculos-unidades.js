const { abrir, esperarRender, escolher, afirmar, fixture } = require('../lib');

/* Configurações > Cálculos e Unidades (as abas do EMIMap): padrão (Albers; ha; coordenadas em graus, minutos e segundos), a troca do
 * método, da função do centroide e das unidades muda a lista Dados e a tabela; as colunas UTM não mudam; a escolha fica guardada no
 * navegador e vai no arquivo de definições, que não troca a guardada. */
module.exports = {
    nome: 'Cálculos e Unidades: padrão, método, centroide, unidades, tabela (UTM fixa), guardadas e no arquivo de definições',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'concavo.kml' });
        const ler = () => page.evaluate(() => {
            const celulas = [...document.querySelectorAll('.rpage .tb tbody tr:first-child')][0], { st } = window.__emilayout;
            return { dados: document.getElementById('dados-list').innerText, folha: [...document.querySelectorAll('.bl.dados p')].map(p => p.innerText).join('\n'), linha: celulas ? [...celulas.children].map(td => td.innerText) : null, area: st.doc.medida.valor, c: [st.doc.centroide.lat, st.doc.centroide.lon] };
        });
        const mudar = async (id, v) => { await escolher(page, id, v); await esperarRender(page, 400); };
        const casas = async (id, v) => { await page.evaluate(([i, n]) => { const c = document.getElementById(i); c.value = n; c.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]); await esperarRender(page, 400); };

        const antes = await ler();
        afirmar.ok(/\d,\d{2} ha\b/.test(antes.folha) && !/hectares/.test(antes.folha), 'área em ha: ' + antes.folha);
        afirmar.ok(/\d+°\d{2}'\d{2},\d{2}"S, \d+°\d{2}'\d{2},\d{2}"W/.test(antes.folha), 'centroide começa em GMS: ' + antes.folha);
        afirmar.ok(/^\d+°\d{2}'\d{2},\d{2}"S$/.test(antes.linha[2]), 'tabela começa em GMS: ' + antes.linha);
        afirmar.igual(await page.$eval('#pref-coordenadas', s => s.value), 'gms', 'aba Unidades mostra o padrão');
        afirmar.ok(!(await page.$('#med-buffer-projecao')), 'sem buffer: o EMILayout não faz buffer');

        await mudar('pref-coordenadas', 'decimal'); await mudar('pref-area', 'm2'); await casas('pref-casas-coordenadas', '4');
        const dec = await ler();
        afirmar.ok(/-?\d+,\d{4}°, -\d+,\d{4}°/.test(dec.folha) && / m²/.test(dec.folha), 'centroide em graus decimais e área em m²: ' + dec.folha);
        afirmar.ok(/^-?\d+,\d{4}°$/.test(dec.linha[2]) && /^-\d+,\d{4}°$/.test(dec.linha[3]), 'tabela em graus decimais: ' + dec.linha);
        afirmar.igual(dec.linha.slice(4), antes.linha.slice(4), 'as colunas UTM não mudam');
        afirmar.igual(dec.area, antes.area, 'as unidades não mudam o valor calculado');

        await mudar('med-area-metodo', 'plano'); await mudar('med-area-projecao', 'utm');
        const utm = await ler();
        afirmar.ok(utm.area !== antes.area && Math.abs(utm.area / antes.area - 1) < 0.003, 'área em UTM: ' + utm.area + ' / ' + antes.area);
        await mudar('med-centroide-funcao', 'centroide');
        afirmar.ok(JSON.stringify((await ler()).c) !== JSON.stringify(antes.c), 'a função do centroide muda o ponto');

        const definicoes = await page.evaluate(async () => JSON.stringify((await import('/js/ui/settings-file.js')).coletar()));
        await page.reload();
        await page.waitForFunction(() => window.__emilayout && document.querySelectorAll('#modelo option').length > 0);
        const guardadas = () => page.evaluate(() => { const m = window.__emilayout.st.medidas; return [m.coordenadas, m.area, m.casas.decimal, m.medicao.area.projecao, m.medicao.centroide.funcao]; });
        afirmar.igual(await guardadas(), ['decimal', 'm2', 4, 'utm', 'centroide'], 'guardadas ao recarregar');

        await page.click('#settings-btn'); await page.click('#settings-tab-medicoes'); await page.click('#med-restaurar');
        await page.click('#settings-close');
        afirmar.igual((await guardadas())[3], 'albers', 'Restaurar padrões');
        const abrirDef = async (texto) => { await page.setInputFiles('#arq-def', { name: 'd.json', mimeType: 'application/json', buffer: Buffer.from(texto) }); await esperarRender(page, 1500); };
        await abrirDef(definicoes);
        afirmar.perto((await ler()).area, utm.area, 1e-6, 'o arquivo de definições traz o método');
        afirmar.igual(await page.$eval('#med-area-projecao', s => s.value), 'utm', 'e a aba o mostra');
        const semMedidas = JSON.parse(definicoes); delete semMedidas.medidas;
        await abrirDef(JSON.stringify(semMedidas));
        afirmar.perto((await ler()).area, antes.area, 1e-6, 'sem medidas no arquivo, valem as guardadas no navegador');

        await page.setInputFiles('#arquivo', fixture('area.kml'));
        await esperarRender(page, 800);
        afirmar.semErros(erros);
        await page.close();
    }
};

/* Caixa de ferramentas, grupos (Chromium): Ferramentas mostra e oculta os botões dele (Criar camada da seleção, Centroide,
 * Buffer, Duplicar, Mesclar camadas, Caixa delimitadora), logo abaixo, e Adicionar camada, os dele (Nova camada, Abrir arquivo), um grupo de cada vez; Editar mostra as ferramentas de edição; os dois grupos não ficam à vista juntos:
 * começar a edição fecha as Ferramentas, e abrir as Ferramentas na edição recolhe as de edição, sem terminar a edição;
 * Editar (ou fechar as Ferramentas) as mostra de novo, e com elas à vista Editar termina a edição. O grupo abre e fecha
 * deslizando (sem movimento reduzido), numa área rebaixada (fundo mais escuro e sombra interna). */
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

const LOTE = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { nome: 'Lote' }, geometry: { type: 'Polygon', coordinates: [[[-47.9, -15.8], [-47.89, -15.8], [-47.89, -15.79], [-47.9, -15.79], [-47.9, -15.8]]] } }] });
const GRUPO = ['ferr-camada-selecao', 'ferr-centroide', 'ferr-buffer', 'ferr-duplicar', 'ferr-mesclar-camadas', 'ferr-caixa'];

module.exports = {
    nome: 'Caixa de ferramentas: Ferramentas mostra e oculta o grupo dele, exclusivo com Editar',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const vistos = () => page.evaluate(() => [...document.querySelectorAll('.caixa-ferramentas .botao-ferramenta')].filter(b => b.checkVisibility({ visibilityProperty: true })).map(b => b.id));
        const aberto = () => page.evaluate(() => document.getElementById('ferr-ferramentas').getAttribute('aria-expanded') === 'true');
        const editando = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.editando);

        afirmar.ok(!(await vistos()).some(id => GRUPO.includes(id)) && !(await aberto()), 'ao abrir, o grupo Ferramentas fica fechado');
        await page.click('#ferr-ferramentas');
        let v = await vistos();
        const i = v.indexOf('ferr-ferramentas');
        afirmar.igual(v.slice(i, i + 1 + GRUPO.length), ['ferr-ferramentas', ...GRUPO], 'Ferramentas aberto: os botões dele logo abaixo');
        afirmar.ok(await aberto() && await page.evaluate(() => document.getElementById('ferr-ferramentas').classList.contains('ativa')), 'Ferramentas destacado e aria-expanded');
        await page.click('#ferr-ferramentas');
        afirmar.ok(!(await vistos()).some(id => GRUPO.includes(id)), 'tocar de novo fecha o grupo');

        // Adicionar camada: Nova camada e Abrir arquivo logo abaixo; um grupo aberto de cada vez
        await page.click('#ferr-adicionar');
        v = await vistos();
        afirmar.igual(v.slice(0, 3), ['ferr-adicionar', 'ferr-nova', 'ferr-abrir'], 'Adicionar camada: Nova camada e Abrir arquivo logo abaixo');
        await page.click('#ferr-ferramentas');
        v = await vistos();
        afirmar.ok(!v.includes('ferr-nova') && GRUPO.every(id => v.includes(id)), 'abrir Ferramentas fecha Adicionar camada');
        await page.click('#ferr-adicionar');
        v = await vistos();
        afirmar.ok(v.includes('ferr-nova') && !v.some(id => GRUPO.includes(id)), 'e o contrário');
        const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ferr-abrir')]);
        afirmar.ok(seletor.isMultiple(), 'Abrir arquivo abre a escolha de arquivos (vários de uma vez)');
        await page.click('#ferr-nova');
        await page.waitForSelector('#camada-nova-dialog[open]');
        await page.click('#camada-nova-dialog .br-button.secondary');
        await page.click('#ferr-adicionar');

        // com Ferramentas aberto, começar a edição fecha o grupo
        await page.setInputFiles('#camadas-arquivo', { name: 'lote.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(LOTE) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item[data-camada]').length === 1);
        await page.click('.camada-item[data-camada] .queue-item-name');
        await page.click('#ferr-ferramentas');
        await page.click('#ferr-editar');
        await page.waitForSelector('.camada-em-edicao');
        v = await vistos();
        afirmar.ok(!(await aberto()) && !v.some(id => GRUPO.includes(id)) && v.includes('ferr-salvar'), 'Editar fecha as Ferramentas e mostra as de edição: ' + v.join(', '));

        // na edição, abrir as Ferramentas recolhe as de edição, e a camada continua em edição
        await page.click('#ferr-poligono');
        await page.click('#ferr-ferramentas');
        v = await vistos();
        afirmar.ok(await editando() && await aberto() && !v.includes('ferr-salvar') && !v.includes('ferr-poligono') && GRUPO.every(id => v.includes(id)), 'Ferramentas na edição: recolhe as de edição, a edição continua: ' + v.join(', '));
        afirmar.igual(await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.ferramenta), 'selecionar', 'o desenho recolhido volta a Selecionar');
        // Editar, com as de edição recolhidas, mostra-as de novo (não termina a edição) e fecha as Ferramentas
        await page.click('#ferr-editar');
        v = await vistos();
        afirmar.ok(await editando() && !(await aberto()) && v.includes('ferr-salvar') && !v.some(id => GRUPO.includes(id)), 'Editar: volta às de edição, Ferramentas fechado');
        // fechar as Ferramentas também mostra as de edição
        await page.click('#ferr-ferramentas');
        await page.click('#ferr-ferramentas');
        afirmar.ok((await vistos()).includes('ferr-salvar') && await editando(), 'fechar Ferramentas: as de edição voltam');
        // com as de edição à vista, Editar termina a edição
        await page.click('#ferr-editar');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        afirmar.ok(!(await vistos()).includes('ferr-salvar'), 'Editar com as de edição à vista: termina a edição');

        // o grupo abre deslizando (sem movimento reduzido), numa área rebaixada: fundo mais escuro que a caixa e sombra interna
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const altura = () => page.evaluate(() => document.getElementById('grupo-ferramentas').getBoundingClientRect().height);
        const trilhaY = () => page.evaluate(() => document.getElementById('ferr-trilha').getBoundingClientRect().y);
        const y0 = await trilhaY();
        await page.click('#ferr-ferramentas');
        await page.waitForTimeout(80);
        const [hMeio, yMeio] = [await altura(), await trilhaY()];
        await page.waitForTimeout(400);
        const [hFim, yFim] = [await altura(), await trilhaY()];
        afirmar.ok(hMeio > 0 && hMeio < hFim && yMeio > y0 && yMeio < yFim, `abre deslizando e empurra os de baixo: altura ${hMeio} → ${hFim}, Gravar trilha ${y0} → ${yMeio} → ${yFim}`);
        const estilo = await page.evaluate(() => { const g = getComputedStyle(document.getElementById('grupo-ferramentas')), c = getComputedStyle(document.getElementById('caixa-ferramentas'));
            return { fundo: g.backgroundColor, caixa: c.backgroundColor, sombra: g.boxShadow }; });
        afirmar.ok(estilo.fundo !== estilo.caixa && /inset/.test(estilo.sombra), 'área do grupo rebaixada: ' + JSON.stringify(estilo));
        await page.click('#ferr-ferramentas');
        await page.waitForTimeout(80);
        const hFechando = await altura();
        await page.waitForTimeout(400);
        afirmar.ok(hFechando > 0 && hFechando < hFim && (await altura()) === 0 && Math.abs((await trilhaY()) - y0) < 1 && !(await vistos()).includes('ferr-centroide'), 'fecha deslizando, e Gravar trilha volta ao lugar');
        afirmar.igual(erros, [], 'sem erros no console');
        await page.close();
    },
};

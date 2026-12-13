/* Excluir vértice (Chromium): a ferramenta só fica ativa com um polígono (ou linha) selecionado; marca os vértices; cada
 * toque apaga o vértice tocado; recusa o vértice cuja saída deixaria o polígono inválido (bordas cruzadas) e o que deixaria
 * menos de 3 vértices; Desfazer volta o vértice. */
const { afirmar, ligarSelecionar } = require('../lib');
const { abrirMapa } = require('./01-carga');

// polígono com uma reentrância: A(0,0) B(4,0) C(4,4) D(2,1) E(0,4). Sem B, a borda D–E cruza A–C
const P = (x, y) => [-34.90 + 0.005 * x, -7.10 + 0.005 * y];
const ANEL = [P(0, 0), P(4, 0), P(4, 4), P(2, 1), P(0, 4), P(0, 0)];

module.exports = {
    nome: 'Excluir vértice: ativa com polígono selecionado, apaga o vértice tocado, recusa geometria inválida e menos de 3 vértices, desfazer',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);
        const vertices = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const f = state.rascunho.find(x => x.geometry.type === 'Polygon');
            return f ? f.geometry.coordinates[0].length - 1 : 0;
        });
        const marcas = () => page.evaluate(() => [...document.querySelectorAll('.leaflet-vertices-excluir-pane path')].map(p => {
            const r = p.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];
        }));
        const tocar = async ([x, y]) => { await page.mouse.click(x, y); await page.waitForTimeout(300); };

        if (!(await page.isVisible('#ferr-nova'))) await page.click('#ferr-adicionar');   // Adicionar camada > Nova camada
        await page.click('#ferr-nova');
        await page.fill('#camada-nova-nome', 'Vértices');
        await page.click('#camada-nova-ok');
        await page.waitForSelector('.camada-em-edicao');
        await page.evaluate(async (anel) => {
            const { bus } = await import('./js/nucleo/aplicativo-estado.js');
            bus.emit('criar-feicao', { type: 'Feature', geometry: { type: 'Polygon', coordinates: [anel] }, properties: {} });
            bus.emit('ajustar');
        }, ANEL);
        await page.waitForTimeout(600);
        await ligarSelecionar(page);
        afirmar.ok(await page.isDisabled('#ferr-vertice'), 'Excluir vértice inativo sem feição selecionada');

        // seleciona tocando perto do vértice A, dentro do polígono
        const m = await page.evaluate(() => { const r = document.querySelector('.leaflet-container path').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
        await tocar([m.x + m.w * 0.85, m.y + m.h * 0.6]);
        afirmar.ok(!(await page.isDisabled('#ferr-vertice')), 'Excluir vértice ativo com o polígono selecionado');
        await page.click('#ferr-vertice');
        await page.waitForTimeout(300);
        let pts = await marcas();
        afirmar.igual(pts.length, 5, 'os 5 vértices marcados');

        // B (índice 1): sem ele, as bordas se cruzariam
        await tocar(pts[1]);
        afirmar.igual(await vertices(), 5, 'vértice B mantido');
        afirmar.ok(/inválido/.test(await toast()), 'aviso de polígono inválido: ' + await toast());

        // D (índice 3): sai, o polígono vira um quadrado
        await tocar(pts[3]);
        afirmar.igual(await vertices(), 4, 'vértice D apagado');
        pts = await marcas();
        afirmar.igual(pts.length, 4, 'marcas atualizadas');
        afirmar.igual(await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.ferramenta), 'vertice', 'a ferramenta continua ativa');

        await tocar(pts[0]);
        afirmar.igual(await vertices(), 3, 'mais um vértice apagado');
        await tocar((await marcas())[0]);
        afirmar.igual(await vertices(), 3, 'o triângulo fica');
        afirmar.ok(/pelo menos 3 vértices/.test(await toast()), 'aviso dos 3 vértices: ' + await toast());

        await page.click('#ferr-desfazer');
        await page.waitForTimeout(300);
        afirmar.igual(await vertices(), 4, 'Desfazer volta o vértice');
        afirmar.igual((await marcas()).length, 0, 'Desfazer sai da ferramenta (sem marcas)');
        afirmar.semErros(erros);
        await page.close();
    }
};

/* Geometria inválida (Chromium): validação dos polígonos (nucleo/edicao/validar.js: polígono em 8, anel com laço, poucos
 * vértices); ao traçar, um círculo em cada vértice e o vértice que cruzaria as bordas recusado; ao salvar, a janela com o
 * motivo e o ponto do erro marcado, Voltar a editar e Salvar assim mesmo. */
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

module.exports = {
    nome: 'Geometria inválida: validar (em 8, laço, poucos vértices), vértices ao traçar, cruzamento recusado e janela do Salvar',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);

        // validação (módulo)
        const r = await page.evaluate(async () => {
            const v = await import('./js/nucleo/edicao/validar.js');
            const d = 0.01, x = -34.9, y = -7.1;
            const casos = {
                oito: [[x, y], [x + d, y + d], [x + d, y], [x, y + d], [x, y]],
                laco: [[x, y], [x + 2 * d, y], [x + 2 * d, y + 2 * d], [x + d, y + 2 * d], [x + d, y + 3 * d], [x + 1.5 * d, y + 3 * d], [x + 1.5 * d, y + 2 * d], [x, y + 2 * d], [x, y]],
                poucos: [[x, y], [x + d, y], [x + d, y], [x, y]],
                quadrado: [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]],
            };
            return Object.fromEntries(Object.entries(casos).map(([n, anel]) => {
                const g = { type: 'Polygon', coordinates: [anel] };
                const e = v.validarPoligono(g);
                return [n, { motivo: e && e.motivo, ponto: !!(e && e.ponto) }];
            }));
        });
        afirmar.ok(r.oito.motivo === 'as bordas se cruzam (autointerseção)' && r.oito.ponto, 'polígono em 8: ' + JSON.stringify(r.oito));
        afirmar.ok(/se cruzam|cruza a si mesmo/.test(r.laco.motivo) && r.laco.ponto, 'anel com laço: ' + JSON.stringify(r.laco));
        afirmar.ok(r.poucos.motivo === 'tem menos de 3 vértices', 'poucos vértices: ' + JSON.stringify(r.poucos));
        afirmar.ok(r.quadrado.motivo === null, 'quadrado válido');

        // camada nova, em edição, com a ferramenta de polígono
        if (!(await page.isVisible('#ferr-nova'))) await page.click('#ferr-adicionar');   // Adicionar camada > Nova camada
        await page.click('#ferr-nova');
        await page.fill('#camada-nova-nome', 'Lotes');
        await page.click('#camada-nova-ok');
        await page.waitForSelector('.camada-em-edicao');
        const m = await page.evaluate(() => { const r = document.getElementById('mapa').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
        const A = [m.x - 100, m.y - 100], B = [m.x + 100, m.y + 100], C = [m.x + 100, m.y - 100], D = [m.x - 100, m.y + 100];
        for (const p of [A, B, C]) { await page.mouse.click(...p); await page.waitForTimeout(150); }
        const pontos = await page.evaluate(() => [...document.querySelectorAll('.leaflet-container path')].filter(p => p.getAttribute('fill') === '#ffffff' && p.getAttribute('stroke') === '#ff7a00').length);
        afirmar.ok(pontos >= 3, `círculo em cada vértice traçado (${pontos})`);
        await page.mouse.move(...D); await page.waitForTimeout(150);
        await page.mouse.click(...D); await page.waitForTimeout(300);
        afirmar.ok(/Vértice recusado: as bordas do polígono se cruzariam/.test(await toast()), 'vértice que cruzaria as bordas recusado: ' + await toast());
        await page.mouse.click(...A); await page.waitForTimeout(150);
        await page.mouse.click(...A); await page.waitForTimeout(300);
        const estado = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return { n: state.rascunho.length, salvas: state.camadas[0].feicoes.length, marcas: document.querySelectorAll('.marca-erro-geometria').length,
                internas: state.camadas[0].feicoes.some(f => 'coordinatePointIds' in f.properties) };
        });
        afirmar.igual((await estado()).n, 1, 'triângulo desenhado (sem o vértice recusado)');

        // polígono em 8 (como viria de um arquivo): Salvar pergunta, marca o erro; Voltar a editar não grava
        const oito = async () => page.evaluate(async () => {
            const { bus } = await import('./js/nucleo/aplicativo-estado.js');
            const x = -34.9, y = -7.1, d = 0.002;
            bus.emit('criar-feicao', { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[x, y], [x + d, y + d], [x + d, y], [x, y + d], [x, y]]] }, properties: { nome: 'Oito' } });
        });
        await oito();
        afirmar.igual((await estado()).n, 2, 'polígono em 8 entra no desenho');
        await page.click('#ferr-salvar');
        await page.waitForSelector('.pergunta-dialog[open]');
        const texto = await page.innerText('.pergunta-dialog[open]');
        afirmar.ok(/Polígono inválido/.test(texto) && /"Oito": as bordas se cruzam/.test(texto) && /Salvar assim mesmo/.test(texto) && /Voltar a editar/.test(texto) && !/Corrigir/.test(texto), 'janela com o motivo: ' + texto.replace(/\s+/g, ' '));
        afirmar.igual((await estado()).marcas, 1, 'ponto do erro marcado no mapa');
        await page.click('.pergunta-dialog[open] .br-button:has-text("Voltar a editar")');
        await page.waitForTimeout(200);
        let e = await estado();
        afirmar.ok(e.salvas === 0 && e.marcas === 1 && !(await page.isDisabled('#ferr-salvar')), 'voltar a editar: nada gravado, o erro continua marcado');

        // Salvar assim mesmo grava a geometria inválida
        await page.click('#ferr-salvar');
        await page.waitForSelector('.pergunta-dialog[open]');
        await page.click('.pergunta-dialog[open] .br-button:has-text("Salvar assim mesmo")');
        await page.waitForTimeout(300);
        e = await estado();
        afirmar.ok(e.salvas === 2 && e.marcas === 0 && !e.internas && /salva \(2 feições\)/.test(await toast()), 'salvar assim mesmo: ' + JSON.stringify(e));
        afirmar.semErros(erros);
        await page.close();
    }
};

const { area } = require('../dados/layout.cjs');
/** Adiciona o NDVI da primeira cena de um período (preparação; precisa de internet) */
async function ndvi(G, de, ate) {
    const p = G.page;
    for (const [i, v] of [['stac-de', de], ['stac-ate', ate], ['stac-max', '10'], ['stac-nuvens', '8']]) await G.valor(i, v);
    await G.js('#stac-buscar'); await p.waitForSelector('.im-th-btn', { timeout: 60000 }); await G.espera(1500);
    await p.click('.im-th-btn[data-i="3"]'); await p.waitForSelector('#im-lado .im-rec', { timeout: 60000 }); await G.espera(1500);
    await p.evaluate(() => { const l = [...document.querySelectorAll('#im-lado label')].find(l => /^NDVI/.test(l.textContent.trim())); l.closest('details')?.setAttribute('open', ''); l.click(); });
    await G.js('#im-add'); await G.espera(600); await G.js('#im-close');
}
module.exports = {
    app: 'layout', titulo: 'Comparar duas datas pelo NDVI', pagina: 'emilayout/composicoes.html#diferenca',
    resultado: 'as duas imagens de NDVI viram uma, a diferença entre as datas (precisa de internet)',
    async preparar(G) {
        const p = G.page;
        await p.setInputFiles('#arquivo', [area()]); await G.valor('modelo', 'a4-retrato-1-imagem'); await G.espera(2500); await G.valor('stac-fonte', 'earth-search'); await G.espera(2500);
        await ndvi(G, '2026-03-01', '2026-05-31');
        // antes da segunda: o aviso "imagem carregada" dá lugar ao dela, que fica fora do layout
        await p.waitForFunction(() => /imagem carregada/.test(document.body.innerText), null, { timeout: 90000 });
        await ndvi(G, '2026-08-01', '2026-09-30');
        await p.waitForFunction(() => document.querySelectorAll('[aria-label^="Diferença"], [title^="Diferença"]').length > 0, null, { timeout: 90000 });
        await G.espera(3000);
        await G.js('#rp-zoom-reset');
        await p.evaluate(() => document.querySelector('[aria-label^="Diferença"], [title^="Diferença"]').scrollIntoView({ block: 'center' })); await G.espera(1500);
    },
    async gravar(G) {
        const elo = '[aria-label^="Diferença"], [title^="Diferença"]', b = await G.page.locator(elo).first().boundingBox();
        await G.legenda('1. Adicione o mesmo índice em duas datas'); await G.ir([b.x - 130, b.y + 8], 800); await G.espera(1800);
        await G.legenda('2. Deixe uma logo abaixo da outra'); await G.ir([b.x - 130, b.y + 52], 700); await G.espera(1500);
        await G.legenda('3. Clique na corrente azul'); await G.clicar(elo, 700);
        G.cortar(); await G.espera(1500); await G.page.waitForFunction(() => !/bandas lidas|atualizando/.test(document.body.innerText) && /imagem carregada/.test(document.body.innerText), null, { timeout: 90000 }); await G.espera(1500); G.voltar();
        await G.legenda('Pronto: a diferença entre as datas está no mapa'); await G.espera(2800);
    },
    conferir: G => G.page.evaluate(() => document.querySelector('.corrente.is-ligada') && !/atualizando/.test(document.querySelector('.rpage').textContent) ? null : 'par não ligado ou imagem incompleta')
};

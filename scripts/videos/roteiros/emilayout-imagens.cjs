const { conjunto } = require('../dados/layout.cjs');
module.exports = {
    app: 'layout', titulo: 'Adicionar uma imagem de satélite', pagina: 'emilayout/imagens.html#buscar',
    resultado: 'imagem Sentinel-2 no mapa 1 (precisa de internet; a espera do download sai do vídeo)',
    async preparar(G) {
        await G.page.setInputFiles('#arquivo', conjunto()); await G.espera(2500); await G.js('#rp-zoom-reset');
        await G.valor('stac-fonte', 'earth-search'); await G.espera(2500);
        for (const [i, v] of [['stac-de', '2026-07-01'], ['stac-ate', '2026-09-30'], ['stac-max', '10']]) await G.valor(i, v);
        await G.page.evaluate(() => document.querySelector('#img-provedor').closest('.select-field').scrollIntoView({ block: 'start' })); await G.espera(3500);
    },
    async gravar(G) {
        const p = G.page;
        await G.legenda('1. Escolha o catálogo, a coleção e o período'); await G.ir('#stac-de', 700); await G.espera(500);
        await G.legenda('2. Limite as nuvens'); await G.clicar('#stac-nuvens', 500); await G.digitar('#stac-nuvens', '8');
        await G.legenda('3. Clique em Buscar imagens'); await G.clicar('#stac-buscar', 600);
        G.cortar(); await p.waitForSelector('.im-th-btn', { timeout: 60000 }); await G.espera(2500); G.voltar(); await G.espera(500);
        await G.legenda('4. Escolha a cena'); await G.clicar('.im-th-btn[data-i="3"]', 700);
        G.cortar(); await p.waitForSelector('#im-lado .im-rec', { timeout: 60000 }); await G.espera(2500); G.voltar(); await G.espera(600);
        await G.legenda('5. Marque o recurso, a composição ou o índice'); await G.clicar('#im-lado label:text-is("visual")', 700);
        await G.legenda('6. Clique em Adicionar e feche'); await G.clicar('#im-add', 600); await G.espera(300); await G.clicar('#im-close', 600);
        G.cortar(); await p.waitForFunction(() => /imagem carregada/.test(document.body.innerText), null, { timeout: 90000 }); await G.espera(1000); G.voltar();
        await G.legenda('Pronto: a imagem está no mapa'); await G.espera(2200);
    },
    conferir: G => G.page.evaluate(() => /imagem carregada/.test(document.body.innerText) ? null : 'imagem não carregada')
};

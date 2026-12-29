const { layout } = require('../dados/completo.cjs');
module.exports = {
    app: 'layout', titulo: 'Uma carta-imagem completa', pagina: 'emilayout/index.html#inicio',
    mostra: true,
    resultado: 'carta A3 com todos os blocos preenchidos e a tabela de vértices',
    async preparar(G) { await layout(G); await G.js('#rp-zoom-reset'); await G.espera(1500); await G.folha(0, 10); },
    async gravar(G) {
        await G.legenda('Logotipos, timbre e título'); await G.espera(1600);
        await G.legenda('Imagem de satélite, localização e dados'); await G.folha(0, 2000, 260); await G.espera(1700);
        await G.legenda('Legenda, norte, escala e projeção'); await G.folha(0, 2000, 600); await G.espera(1700);
        await G.legenda('Notas, fontes, imagens e responsável'); await G.folha(0, 1800, 940); await G.espera(1900);
        await G.legenda('Tabela de vértices'); await G.folha(1, 1500); await G.espera(1800);
    },
    conferir: G => G.page.evaluate(() => { const t = document.querySelector('.report-viewport').textContent; return ['Minha Instituição', 'CARTA-IMAGEM', '00000.000000/2026-00', 'Carta de demonstração', 'Maria Exemplo', 'Lista de Vértices'].filter(x => !t.includes(x)).join() || (/preencher/.test(t) ? 'dado por preencher' : null); })
};

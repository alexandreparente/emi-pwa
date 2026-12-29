const { relatorio } = require('../dados/completo.cjs');
module.exports = {
    app: 'photo', titulo: 'Um relatório completo', pagina: 'emiphoto/index.html#inicio',
    mostra: true,
    resultado: 'relatório de três páginas: cabeçalho e mapa, fotos numeradas e responsáveis',
    async preparar(G) { await relatorio(G); await G.folha(0, 10); },
    async gravar(G) {
        await G.legenda('Logotipo, timbre, título e processo'); await G.espera(1700);
        await G.legenda('Mapa com a posição das fotos'); await G.folha(0, 1800, 330); await G.espera(1800);
        await G.legenda('Fotos numeradas, com posição e data'); await G.folha(1, 1800, 130); await G.espera(1300); await G.folha(1, 1800, 620); await G.espera(900);
        await G.legenda('Local, data e responsáveis'); await G.folha(2, 1800); await G.espera(2000);
    },
    conferir: G => G.page.evaluate(() => { const t = document.querySelector('.report-viewport').textContent; return ['Minha Instituição', 'RELATÓRIO DE VISTORIA', 'Processo nº', 'Foto 05', 'Maria Exemplo', 'outubro de 2026'].filter(x => !t.includes(x)).join() || null; })
};

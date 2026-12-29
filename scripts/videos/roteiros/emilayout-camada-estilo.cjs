const { conjunto } = require('../dados/layout.cjs');
module.exports = {
    app: 'layout', titulo: 'Mudar o estilo de uma camada', pagina: 'emilayout/camadas.html#editar',
    resultado: 'a área usa o modelo Área embargada, com traço de 1 mm, no mapa e na legenda',
    async preparar(G) { await G.page.setInputFiles('#arquivo', conjunto()); await G.valor('modelo', 'a4-retrato-1-imagem'); await G.espera(3500); await G.js('#rp-zoom-reset'); await G.espera(1200); },
    async gravar(G) {
        await G.legenda('1. Na linha da camada, clique em Propriedades'); await G.clicar('[aria-label="Propriedades da camada Área de estudo"]', 800); await G.espera(300);
        await G.legenda('2. Escolha um modelo da camada'); await G.escolher('camada-modelo', 'o-area-embargada');
        await G.legenda('3. Mude o nome que sai na legenda'); await G.clicar('#camada-nome', 450); await G.digitar('#camada-nome', 'Área vistoriada');
        await G.legenda('4. Aumente a largura do traço'); await G.rolar('#camada-largura'); await G.clicar('#camada-largura', 450); await G.digitar('#camada-largura', '1');
        await G.legenda('5. Clique em Salvar'); await G.clicar('#camada-salvar', 600); await G.espera(600);
        await G.legenda('Pronto: a camada mudou na lista e no mapa'); await G.espera(2400);
    },
    conferir: G => G.page.evaluate(() => /Área vistoriada/.test(document.querySelector('.rpage').textContent) ? null : 'sem o nome novo na legenda')
};

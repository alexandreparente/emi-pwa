const { conjunto } = require('../dados/layout.cjs');
const meio = (G, s) => G.page.locator(s).first().boundingBox().then(b => [b.x + b.width / 2, b.y + b.height / 2]);
const { logotipo } = require('../dados/logotipos.cjs');
module.exports = {
    app: 'layout', titulo: 'Criar um modelo de layout', pagina: 'emilayout/modelo.html#criar',
    resultado: 'modelo próprio "Carta com nota", com um bloco Texto a mais, na lista de modelos',
    async preparar(G) { await G.page.setInputFiles('#arquivo', conjunto()); await G.espera(1500); await logotipo(G, 'EMILayout'); await G.espera(3000); await G.js('#rp-zoom-reset'); await G.espera(800); await G.js('#settings-btn'); await G.espera(300); await G.js('#settings-tab-modelos'); await G.espera(500); },
    async gravar(G) {
        await G.legenda('1. Em Configurações > Modelos, clique em Criar'); await G.clicar('#settings-modelos-add', 700); await G.espera(500);
        await G.legenda('2. Dê o nome'); await G.clicar('#ed-nome', 450); await G.digitar('#ed-nome', 'Carta com nota');
        await G.legenda('3. Escolha o modelo de partida'); await G.escolher('ed-base', 'a4-retrato-1-imagem'); await G.espera(500);
        await G.legenda('4. Clique em um bloco para inserir'); await G.clicar('.ed-bib-item[data-tipo="texto"]', 700); await G.espera(500);
        await G.legenda('5. Arraste o bloco até o lugar'); const p = await meio(G, '.ed-bk.sel'); await G.arrastar(p, [p[0] + 70, p[1] + 145]);
        await G.legenda('6. Clique em Salvar'); await G.clicar('#ed-salvar', 700); await G.espera(500);
        await G.legenda('Pronto: o modelo está na lista'); await G.espera(2000);
    },
    conferir: G => G.page.evaluate(() => [...document.querySelectorAll('#modelo option')].some(o => /Carta com nota/.test(o.textContent)) ? null : 'sem o modelo na lista')
};

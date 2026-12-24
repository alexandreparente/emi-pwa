const fs = require('fs'), path = require('path');
const { vista } = require('../dados/mapa.cjs');
// rede de ruas da Paraíba: não vai para o Git; gere com scripts/gerar-efrb.mjs ou baixe da página inicial do site
const pasta = path.resolve(__dirname, '../../../dist/efrb');
const rede = () => { const f = fs.existsSync(pasta) && fs.readdirSync(pasta).find(f => /^PB-offroad.*\.efrb$/.test(f)); if (!f) throw new Error('falta dist/efrb/PB-offroad-*.efrb'); return path.join(pasta, f); };
module.exports = {
    app: 'map', titulo: 'Traçar uma rota sem internet', pagina: 'emimap/rota.html#tracar', gps: { latitude: -7.1195, longitude: -34.8790, accuracy: 5 },
    resultado: 'linha azul até o endereço, com distância e tempo',
    async preparar(G) {
        await G.js('#settings-btn'); await G.js('#settings-tab-rotas');
        await G.page.setInputFiles('#rotas-carregar', rede());
        await G.page.waitForFunction(() => /PB-offroad/.test(document.getElementById('rotas-redes-list').textContent), null, { timeout: 60000 });
        await G.valor('rotas-endereco-nome', 'Base de campo'); await G.valor('rotas-endereco-coord', '-7.0290, -34.8420'); await G.js('#rotas-endereco-add');
        await G.espera(300); await G.js('#settings-close'); await G.js('#gps-switch'); await G.espera(1000);
        await vista(G, [-34.86, -7.075], 12);
    },
    async gravar(G) {
        await G.legenda('1. Abra o seletor da barra de pesquisa'); await G.clicar('#pesquisa-modo', 700);
        await G.legenda('2. Escolha Traçar rota'); await G.clicar('#pesquisa-menu-rota', 600); await G.espera(400);
        await G.legenda('3. A origem é a sua posição; escolha o destino'); await G.clicar('#rota-destino', 500); await G.espera(300);
        await G.clicar('#pesquisa-resultados .pesquisa-item-nome:text-is("Base de campo")', 500); await G.espera(200);
        if (await G.page.evaluate(() => document.getElementById('rota-resultado').hidden && !document.getElementById('rota-ir').disabled)) await G.clicar('#rota-ir', 500);
        await G.page.waitForFunction(() => !document.getElementById('rota-resultado').hidden, null, { timeout: 60000 });
        await G.legenda('Pronto: a distância e o tempo estimado'); await G.ir('#rota-resumo', 600); await G.espera(2600);
    },
    conferir: G => G.page.evaluate(() => /km/.test(document.getElementById('rota-resumo').textContent) ? null : 'sem distância')
};

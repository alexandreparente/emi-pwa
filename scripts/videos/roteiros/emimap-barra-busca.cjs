const fs = require('fs'), path = require('path');
const { vista, dados } = require('../dados/mapa.cjs');
// rede de ruas da Paraíba, a mesma do emimap-rota: não vai para o Git
const pasta = path.resolve(__dirname, '../../../dist/efrb');
const rede = () => { const f = fs.existsSync(pasta) && fs.readdirSync(pasta).find(f => /^PB-offroad.*\.efrb$/.test(f)); if (!f) throw new Error('falta dist/efrb/PB-offroad-*.efrb'); return path.join(pasta, f); };
const rotaPronta = G => G.page.waitForFunction(() => !document.getElementById('rota-resultado').hidden, null, { timeout: 15000 });
module.exports = {
    app: 'map', titulo: 'Barra de busca: coordenadas e camadas', pagina: 'emimap/tabela.html#barra-busca', gps: { latitude: -7.1195, longitude: -34.8790, accuracy: 5 },
    resultado: 'o ponto entra na camada Coordenadas, e a rota até outra coordenada, na camada Rotas, que já tinha uma',
    async preparar(G) {
        await G.js('#settings-btn'); await G.js('#settings-tab-rotas');
        await G.page.setInputFiles('#rotas-carregar', rede());
        await G.page.waitForFunction(() => /PB-offroad/.test(document.getElementById('rotas-redes-list').textContent), null, { timeout: 30000 });
        await G.js('#settings-close'); await G.js('#gps-switch'); await G.espera(1000);
        // uma rota já guardada, para o botão mostrar "Adicionar a Rotas" e a seta
        await G.js('#pesquisa-modo'); await G.js('#pesquisa-menu-rota');
        await G.page.fill('#rota-destino', '-7,0290 -34,8420'); await G.espera(500); await G.js('#rota-ir'); await rotaPronta(G);
        await G.js('#rota-camada'); await G.espera(500); await G.js('#pesquisa-limpar'); await G.espera(300);
        await G.page.evaluate(() => document.activeElement.blur());   // sem o contorno de foco da preparação
        await G.page.mouse.click(200, 500);
        await vista(G, [-34.8430, -7.1190], 13);
    },
    async gravar(G) {
        await G.legenda('1. No seletor da barra, escolha Lat, lon'); await G.clicar('#pesquisa-modo', 500); await G.clicar('#pesquisa-menu-xy', 400);
        await G.legenda('2. Digite a latitude e a longitude'); await G.digitar('#pesquisa-campo', '-7,115 -34,823'); await G.espera(300); await G.clicar('#pesquisa-item-0', 400); await G.espera(500);
        await G.legenda('3. Toque em Criar camada para guardar o ponto'); await G.clicar('#coordenada-camada', 500); await G.espera(500);
        await G.legenda('4. No seletor, escolha Traçar rota'); await G.clicar('#pesquisa-modo', 500); await G.clicar('#pesquisa-menu-rota', 400);
        await G.legenda('5. O destino também aceita coordenada'); await G.digitar('#rota-destino', '-7,115 -34,823'); await G.espera(300); await G.clicar('#pesquisa-item-0', 400);
        await rotaPronta(G);
        await G.legenda('6. Na seta, escolha a camada'); await G.clicar('#rota-camada-abrir', 500); await G.espera(400); await G.clicar('#rota-camada-menu .pesquisa-menu-item:has-text("Rotas")', 350);
        await G.legenda('7. Toque em Adicionar a Rotas'); await G.clicar('#rota-camada', 450); await G.espera(300);
        await G.legenda('Pronto: o ponto e a rota estão guardados'); await G.espera(1700);
    },
    async conferir(G) {
        const n = async c => (await dados(G, c))?.feicoes.length, tem = [await n('Coordenadas'), await n('Rotas')];
        return tem.join() === '1,2' ? null : tem;
    }
};

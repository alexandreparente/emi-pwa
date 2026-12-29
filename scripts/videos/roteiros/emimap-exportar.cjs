const fs = require('fs');
const { areasEstrada, selecionar } = require('../dados/mapa.cjs');
let baixado;
module.exports = {
    app: 'map', titulo: 'Salvar uma camada em arquivo', pagina: 'emimap/exportar.html#camada',
    resultado: 'arquivo GeoJSON com as 3 áreas',
    preparar: G => areasEstrada(G),
    async gravar(G) {
        await G.legenda('1. Abra o painel e selecione a camada'); await selecionar(G, 'Áreas');
        await G.legenda('2. Toque em Salvar, no rodapé'); await G.clicar('#exportar-btn', 700); await G.espera(700);
        await G.legenda('3. Escolha GeoJSON ou KML');
        const espera = G.page.waitForEvent('download', { timeout: 10000 }); await G.clicar('#exportar-geojson', 700);
        baixado = await espera;
        await G.legenda('Pronto: o arquivo está nos downloads'); await G.espera(2000);
    },
    async conferir() { const n = JSON.parse(fs.readFileSync(await baixado.path(), 'utf8')).features.length; return /\.geojson$/.test(baixado.suggestedFilename()) && n === 3 ? null : { arquivo: baixado.suggestedFilename(), n }; }
};

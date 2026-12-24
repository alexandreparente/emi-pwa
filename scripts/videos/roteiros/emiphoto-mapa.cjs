const fotos = require('../dados/fotos.cjs');
module.exports = {
    app: 'photo', titulo: 'Incluir o mapa das fotos', pagina: 'emiphoto/mapas.html#secao',
    resultado: 'página de mapa com a posição numerada das fotos',
    async preparar(G) { await G.page.setInputFiles('#files-upload', fotos); await G.espera(3500); await G.js('#rp-zoom-reset'); await G.espera(1500); },
    async gravar(G) {
        await G.legenda('1. Vá até 7. Mapa de Localização'); await G.rolar('label[for="map-overview"]'); await G.espera(700);
        await G.legenda('2. Marque Mapa de localização da seção'); await G.clicar('label[for="report-sec-maps"]', 700); await G.espera(600);
        await G.legenda('3. Ajuste o nível de zoom'); await G.rolar('#map-zoom-section'); await G.ir('#map-zoom-section', 500); await G.page.focus('#map-zoom-section');
        for (let i = 0; i < 2; i++) { await G.page.keyboard.press('ArrowRight'); await G.espera(300); }
        await G.page.evaluate(() => document.querySelector('.rpage').scrollIntoView({ behavior: 'smooth', block: 'center' }));
        await G.legenda('Pronto: o mapa numera a posição das fotos'); await G.espera(3500);
    },
    conferir: G => G.page.evaluate(() => document.getElementById('report-sec-maps').checked ? null : 'mapa desmarcado')
};

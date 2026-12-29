/* Logotipos de exemplo do EMILayout e do EMIPhoto: os ícones dos três aplicativos, postos na galeria do usuário (Configurações > Logotipos) */
const path = require('path');
const nomes = { layout: 'EMILayout', photo: 'EMIPhoto', map: 'EMIMap' };
/** Põe os três na galeria (preparação) */
async function galeria(G) {
    await G.js('#settings-btn'); await G.espera(200);
    for (const [app, nome] of Object.entries(nomes)) {
        await G.page.setInputFiles('#settings-logo-file', path.join(__dirname, '../../../packages', app, 'assets/icons/icon.svg'));
        await G.page.waitForSelector('#settings-logo-add:not([disabled])', { state: 'attached' });
        await G.valor('settings-logo-name', nome);
        await G.js('#settings-logo-add'); await G.espera(300);
    }
    await G.js('#settings-close'); await G.espera(200);
}
const ladrilho = nome => `#logo-gallery .gallery-tile:has-text("${nome}")`;
/** Galeria com os três e o logotipo dado no documento (preparação) */
async function logotipo(G, nome) {
    await galeria(G);
    await G.js('#logo-gallery-btn'); await G.espera(300);
    await G.page.click(ladrilho(nome)); await G.espera(300);
    await G.page.evaluate(() => { const d = document.getElementById('logo-gallery'); if (d.open) document.getElementById('logo-gallery-close').click(); });
    await G.js('#logo-add-btn'); await G.espera(300);
}
module.exports = { galeria, logotipo, ladrilho };

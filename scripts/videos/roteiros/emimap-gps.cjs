const { vista } = require('../dados/mapa.cjs');
const aqui = { latitude: -7.1445, longitude: -34.8625, accuracy: 4 };
module.exports = {
    app: 'map', titulo: 'Ver a posição e gravar a trilha', pagina: 'emimap/gps.html#posicao', gps: aqui,
    resultado: 'a trilha aparece no mapa e no topo da lista, com o comprimento',
    preparar: G => vista(G, [-34.8640, -7.1455], 15),
    async gravar(G) {
        await G.legenda('1. Toque em Minha posição'); await G.clicar('#mapa-posicao', 800); await G.espera(2000);
        await G.legenda('2. Toque em Gravar trilha'); await G.clicar('#ferr-trilha', 800); await G.espera(300);
        await G.legenda('3. Caminhe: a trilha aparece no mapa'); await G.ir([200, 560], 500);
        for (let i = 1; i <= 9; i++) { await G.gps({ latitude: aqui.latitude + i * .00016, longitude: aqui.longitude + Math.sin(i / 2) * .0003, accuracy: 4 }); await G.espera(560); }
        await G.legenda('4. Toque de novo para parar a gravação'); await G.clicar('#ferr-trilha', 800); await G.espera(1700);
    },
    conferir: G => G.page.evaluate(() => /Trilha/.test(document.querySelector('.camada-item')?.textContent || '') ? null : 'sem trilha na lista')
};

const fotos = require('../dados/fotos.cjs');
const linha = k => `.queue-item:nth-child(${k})`;
const nomes = G => G.page.evaluate(() => [...document.querySelectorAll('.rpage .rp-photo img')].map(i => i.alt));
let antes;
const { logotipo } = require('../dados/logotipos.cjs');
module.exports = {
    app: 'photo', titulo: 'Ordenar e ocultar fotos', pagina: 'emiphoto/fotos.html#ordenar',
    resultado: 'a terceira foto sobe para o segundo lugar e a primeira sai do relatório',
    async preparar(G) { await G.page.setInputFiles('#files-upload', fotos); await G.espera(1500); await logotipo(G, 'EMIPhoto'); await G.espera(3500); await G.js('#rp-zoom-reset'); await G.espera(1200); antes = await nomes(G); },
    async gravar(G) {
        await G.legenda('1. Use as setas para mudar a ordem'); await G.clicar(linha(3) + ' [title="Mover para cima"]', 800); await G.espera(1500);
        await G.legenda('2. Se preferir, arraste a foto na lista'); await G.ir(linha(2) + ' .queue-item-name', 600); await G.espera(1400);
        await G.legenda('3. Clique no olho para ocultar'); await G.clicar(linha(1) + ' .queue-item-olho', 700); await G.espera(1500);
        await G.legenda('Pronto: a foto oculta sai do relatório'); await G.ir([760, 330], 700); await G.espera(2300);
    },
    conferir: async G => { const d = await nomes(G); return d.length === antes.length - 1 && d[0] === antes[2] && d[1] === antes[1] && d[2] === antes[3] ? null : { antes, depois: d }; }
};

const { vista, feicoes } = require('../dados/mapa.cjs');
const V = [[-34.8668, -7.1425], [-34.8618, -7.1418], [-34.8606, -7.1462], [-34.8655, -7.1478]];
module.exports = {
    app: 'map', titulo: 'Criar uma camada e desenhar uma área', pagina: 'emimap/edicao.html#desenhar',
    resultado: 'camada Vistoria com 1 feição salva',
    preparar: G => vista(G, [-34.8640, -7.1455], 15),
    async gravar(G) {
        await G.legenda('1. Adicionar camada > Nova camada'); await G.clicar('#ferr-adicionar', 700); await G.clicar('#ferr-nova', 450);
        await G.legenda('2. Dê o nome e escolha o tipo'); await G.clicar('#camada-nova-nome', 450); await G.digitar('#camada-nova-nome', 'Vistoria');
        await G.clicar('label[for="camada-nova-tipo-poligono"]', 450); await G.clicar('#camada-nova-ok', 500);
        await G.legenda('3. Toque em Desenhar polígono');
        if (await G.page.$('#ferr-poligono.ativa')) await G.ir('#ferr-poligono', 600); else await G.clicar('#ferr-poligono', 600);
        await G.legenda('4. Marque os vértices e feche no primeiro');
        for (const v of [...V, V[0]]) await G.clicar(await G.ponto(v), 500);
        await G.legenda('5. Toque em Salvar'); await G.clicar('#ferr-salvar', 700);
        await G.legenda('Pronto: a área está na camada nova'); await G.espera(1700);
    },
    conferir: async G => { const t = await feicoes(G, 'Vistoria'); return /1 (feição|polígono)/.test(t) ? null : t; }
};

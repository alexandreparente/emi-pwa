const { doisLotes, pontosLotes, feicoes } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Separar os lotes de um multipolígono', pagina: 'emimap/edicao.html#separar',
    resultado: 'a camada passa de 1 para 2 feições, cada lote com a sua área',
    preparar: G => doisLotes(G),
    async gravar(G) {
        const toca = async (k, ms = 700) => G.clicar(await G.ponto(pontosLotes[k]), ms);
        await G.legenda('1. Com a camada selecionada, toque em Editar'); await G.clicar('#ferr-editar', 700);
        await G.legenda('2. Toque em um lote: os dois são selecionados'); await toca('lote1'); await G.espera(1000);
        await G.legenda('É uma feição só, com a área total'); await G.espera(1700);
        await G.legenda('3. Toque em Separar feições'); await G.clicar('#ferr-separar', 700); await G.espera(300);
        await G.legenda('4. Toque no lote que vai ser separado'); await toca('lote2'); await G.espera(1200);
        await G.legenda('5. Toque em cada lote: a seleção é de um só'); await toca('lote1', 600); await G.espera(1000); await toca('lote2', 600); await G.espera(1000);
        await G.legenda('6. Toque em Salvar'); await G.clicar('#ferr-salvar');
        await G.legenda('Pronto: duas feições, cada uma com a sua área'); await G.espera(1900);
    },
    conferir: async G => { const t = await feicoes(G, 'Lotes'); return /\b2 /.test(t) ? null : t; }
};

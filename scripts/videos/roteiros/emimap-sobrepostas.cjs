const { loteApp, pontosLote, selecionar, feicoes } = require('../dados/mapa.cjs');
module.exports = {
    app: 'map', titulo: 'Separar a APP e o uso comum de um lote', pagina: 'emimap/edicao.html#sobrepostas',
    limite: 30,   // exceção aprovada em 24/12/2026: a operação é mais complexa e o vídeo a mostra inteira
    resultado: 'ficam 2 feições na camada Lote: uso comum e APP dentro do lote',
    preparar: G => loteApp(G),
    async gravar(G) {
        await G.legenda('1. Selecione a camada da APP'); await selecionar(G, 'APP 30 m');
        await G.legenda('2. Dedo parado na APP > Copiar feição'); await G.segurar(await G.ponto(pontosLote.app)); await G.clicar(':visible:text-is("Copiar feição")', 500);
        await G.legenda('3. Selecione a camada do lote'); await selecionar(G, 'Lote');
        await G.legenda('4. Toque em Editar e em Colar feição'); await G.clicar('#ferr-editar'); await G.clicar('#ferr-colar'); await G.espera(500);
        await G.legenda('5. Toque no lote, fora da APP'); await G.clicar(await G.ponto(pontosLote.uso), 700); await G.espera(300);
        await G.legenda('6. Toque em Separar feições sobrepostas'); await G.clicar('#ferr-sobrepostas', 700); await G.espera(200);
        await G.legenda('7. Toque na APP: o aviso mostra as três áreas'); await G.clicar(await G.ponto(pontosLote.app), 700); await G.espera(2200);
        await G.legenda('8. Toque na parte fora do lote e em Excluir'); await G.clicar(await G.ponto(pontosLote.app), 400); await G.espera(300); await G.clicar('#ferr-excluir', 700); await G.espera(400);
        await G.legenda('9. Toque em Salvar'); await G.clicar('#ferr-salvar'); await G.espera(200);
        await G.legenda('Pronto: APP e uso comum, cada um com a sua área'); await G.clicar('#ferr-editar', 500); await G.ir([120, 620], 500); await G.espera(2200);
    },
    conferir: async G => { const t = await feicoes(G, 'Lote'); return /\b2 /.test(t) ? null : t; }
};

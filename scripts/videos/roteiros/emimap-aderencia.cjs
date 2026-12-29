const { carregar, areas, estilo, marcar, vista, dados, editar, salvar } = require('../dados/mapa.cjs');
// vizinha da Área 1: dois vértices em comum, tocados de propósito fora do lugar
const A = [-34.8606, -7.1408], B = [-34.8588, -7.1462], C = [-34.8556, -7.1452], D = [-34.8558, -7.1410];
module.exports = {
    app: 'map', titulo: 'Desenhar uma área vizinha, sem falhas', pagina: 'emimap/edicao.html#aderencia',
    resultado: 'a área nova usa os mesmos dois vértices da divisa da Área 1',
    async preparar(G) {
        await carregar(G, { 'Áreas': [areas[0]] }); await estilo(G, 'Áreas', { cor: '#168821', transparencia: 70, traco: 2.5 });
        await marcar(G, 'Áreas'); await vista(G, [-34.8580, -7.1438], 16);
    },
    async gravar(G) {
        const perto = async (c, dx, dy) => { const p = await G.ponto(c); return [p[0] + dx, p[1] + dy]; };
        await G.legenda('1. Com a camada selecionada, abra Edição > Editar'); await editar(G);
        await G.legenda('2. Toque em Desenhar polígono'); await G.clicar('#ferr-poligono', 600);
        await G.legenda('3. Toque perto do vértice: o ponto gruda nele'); await G.clicar(await perto(A, 14, -8), 900); await G.espera(900);
        await G.clicar(await perto(B, 14, 8), 900); await G.espera(900);
        await G.legenda('4. Marque os outros pontos'); await G.clicar(await G.ponto(C), 500); await G.clicar(await G.ponto(D), 500);
        await G.legenda('5. Feche no primeiro vértice'); await G.clicar(await G.ponto(A), 600); await G.espera(300);
        await G.legenda('6. Toque em Editar e em Salvar'); await salvar(G);
        await G.legenda('Pronto: a divisa é a mesma nas duas áreas'); await G.espera(1900);
    },
    conferir: async G => {
        const fs = (await dados(G, 'Áreas')).feicoes, n = fs[fs.length - 1].geometry, an = (n.type === 'MultiPolygon' ? n.coordinates[0] : n.coordinates)[0];
        const tem = ([x, y]) => an.some(c => Math.abs(c[0] - x) < 1e-7 && Math.abs(c[1] - y) < 1e-7);
        return fs.length === 2 && tem(A) && tem(B) ? null : { n: fs.length, an };
    }
};

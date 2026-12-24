/* Dados de exemplo do EMIMap. Áreas, estrada e lote são fictícios, em João Pessoa/PB.
 * O traçado do rio é do OpenStreetMap (© colaboradores do OpenStreetMap, ODbL). */
const feicao = (props, type, coordinates) => ({ type: 'Feature', properties: props, geometry: { type, coordinates } });
const anel = a => [[...a, a[0]]];
const arquivo = (nome, features) => ({ name: nome + '.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features })) });

const estrada = [feicao({ name: 'Trecho 1', piso: 'Terra' }, 'LineString',
    [[-34.8790, -7.1530], [-34.8765, -7.1512], [-34.8738, -7.1506], [-34.8712, -7.1488], [-34.8690, -7.1462], [-34.8684, -7.1436]])];
const areas = [
    feicao({ name: 'Área 1', uso: 'Mata', ano: 2024 }, 'Polygon', anel([[-34.8668, -7.1418], [-34.8606, -7.1408], [-34.8588, -7.1462], [-34.8640, -7.1482], [-34.8676, -7.1456]])),
    feicao({ name: 'Área 2', uso: 'Mata', ano: 2025 }, 'Polygon', anel([[-34.8640, -7.1482], [-34.8588, -7.1462], [-34.8572, -7.1512], [-34.8622, -7.1526]])),
    feicao({ name: 'Área 3', uso: 'Pastagem', ano: 2025 }, 'Polygon', anel([[-34.8606, -7.1408], [-34.8545, -7.1402], [-34.8530, -7.1448], [-34.8588, -7.1462]]))
];
const divisa = [[-34.885419, -7.238422], [-34.885243, -7.238757], [-34.885071, -7.238961], [-34.884862, -7.239183], [-34.884519, -7.239357], [-34.884276, -7.239428]];
const rio = [feicao({ name: 'Rio' }, 'LineString', [[-34.885971, -7.237562], [-34.885762, -7.237798], [-34.885567, -7.23812], ...divisa,
    [-34.883729, -7.23948], [-34.883338, -7.239504], [-34.882995, -7.239499]])];
const lote = [feicao({ name: 'Lote' }, 'Polygon', anel([...divisa, [-34.883468, -7.238513], [-34.884521, -7.237337]]))];
/** Dois lotes fictícios, separados por uma faixa, numa feição só (multipolígono) */
const lotes = [feicao({ name: 'Lotes 1 e 2' }, 'MultiPolygon', [
    anel([[-34.88535, -7.23745], [-34.88390, -7.23760], [-34.88400, -7.23855], [-34.88545, -7.23845]]),
    anel([[-34.88548, -7.23865], [-34.88402, -7.23876], [-34.88420, -7.23955], [-34.88528, -7.23948]])])];
const pontosLotes = { lote1: [-34.88495, -7.23770], lote2: [-34.88495, -7.23928], centro: [-34.88455, -7.23868] };
/** Onde tocar: na APP fora do lote, no lote fora da APP, e o centro da vista */
const pontosLote = { app: [-34.885567, -7.23812], uso: [-34.884129, -7.238111], centro: [-34.884596, -7.23864] };

const item = nome => `.camada-item:has(.queue-item-name > span:first-child:text-is("${nome}"))`;
const nome = n => item(n) + ' .queue-item-name';

async function carregar(G, camadas) {
    await G.page.setInputFiles('#camadas-arquivo', Object.entries(camadas).map(([n, f]) => arquivo(n, f)));
    await G.page.waitForFunction(n => document.querySelectorAll('.camada-item').length === n, Object.keys(camadas).length);
}
/** Seleciona a camada sem mostrar (preparação) */
const marcar = (G, n) => G.page.evaluate(n => [...document.querySelectorAll('.camada-item .queue-item-name')].find(e => e.firstElementChild.textContent.trim() === n).click(), n);
/** Muda nome, cor, transparência e traço da camada (preparação) */
async function estilo(G, n, { cor, transparencia, traco, novoNome }) {
    await marcar(G, n);
    await G.page.evaluate(n => [...document.querySelectorAll('.camada-item')].find(e => e.querySelector('.queue-item-name span').textContent.trim() === n).querySelector('[aria-label="Propriedades"]').click(), n);
    await G.page.waitForSelector('#camada-dialog[open]');
    for (const [id, v] of [['camada-nome', novoNome], ['camada-cor', cor], ['camada-transparencia', transparencia], ['camada-espessura', traco]]) if (v != null) await G.valor(id, v);
    await G.js('#camada-salvar');
    await G.espera(200);
}
async function vista(G, [lon, lat], zoom) {
    await G.page.evaluate(([x, y, z]) => __mapa.setView([y, x], z, { animate: false }), [lon, lat, zoom]);
    await G.espera(4500);   // blocos do mapa base
}
/** Abre com as camadas Áreas e Estrada; a Estrada fica selecionada */
async function areasEstrada(G, centro = [-34.8615, -7.1465], zoom = 15) {
    await carregar(G, { 'Áreas': areas, 'Estrada': estrada });
    await estilo(G, 'Áreas', { cor: '#168821', transparencia: 70, traco: 2.5 });
    await estilo(G, 'Estrada', { cor: '#d11507', traco: 4 });
    await vista(G, centro, zoom);
}
/** Abre com Lote, Rio e APP 30 m (o buffer do rio); o Rio fica selecionado */
async function loteApp(G) {
    await carregar(G, { Lote: lote, Rio: rio });
    await marcar(G, 'Rio');
    await G.js('#ferr-ferramentas'); await G.js('#ferr-buffer');
    await G.valor('buffer-distancia', '30'); await G.js('#buffer-ok');
    await G.page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 3);
    await G.js('#ferr-ferramentas');
    await estilo(G, 'Rio (buffer)', { novoNome: 'APP 30 m', cor: '#168821', transparencia: 60, traco: 2.5 });
    await estilo(G, 'Lote', { cor: '#5c2d91', transparencia: 80, traco: 3 });
    await estilo(G, 'Rio', { cor: '#1f6fd6', traco: 4 });
    await marcar(G, 'Lote');
    await G.js('#ferr-grupo-rotulos'); await G.js('#ferr-medidas'); await G.js('#ferr-grupo-rotulos');
    await marcar(G, 'Rio');
    await vista(G, pontosLote.centro, 18);
}
/** Abre com a camada Lotes (um multipolígono), selecionada e com Rotular medidas ligado */
async function doisLotes(G) {
    await carregar(G, { Lotes: lotes });
    await estilo(G, 'Lotes', { cor: '#5c2d91', transparencia: 80, traco: 3 });
    await marcar(G, 'Lotes');
    await G.js('#ferr-grupo-rotulos'); await G.js('#ferr-medidas'); await G.js('#ferr-grupo-rotulos');
    await vista(G, pontosLotes.centro, 18);
}
/** Mostra a escolha da camada na lista: abre o painel, toca no nome e fecha */
async function selecionar(G, n) { await G.painel(); await G.clicar(nome(n)); await G.painel(); }
/** Feições guardadas da camada (GeoJSON), para conferir geometria e atributos; null se ela não existir */
const dados = (G, n) => G.page.evaluate(async n => {
    const { state } = await import(new URL('js/nucleo/aplicativo-estado.js', document.baseURI).href);
    const c = state.camadas.find(c => c.nome === n);
    return c ? JSON.parse(JSON.stringify({ tipo: c.tipo, campos: c.campos, imagem: c.imagem && { formato: c.imagem.formato, recorte: c.imagem.recorte }, feicoes: c.feicoes || [] })) : null;
}, n);
/** Texto da camada na lista ("Áreas 3 feições"), para conferir o resultado; termina a edição, que esconde a contagem */
async function feicoes(G, n) {
    await G.page.evaluate(() => { if (/Camada em edição/.test(document.querySelector('.camada-item').parentElement.textContent)) document.getElementById('ferr-editar').click(); });
    await G.espera(400);
    return G.page.evaluate(n => {
        const e = [...document.querySelectorAll('.camada-item')].find(e => e.querySelector('.queue-item-name span').textContent.trim() === n);
        return e ? [...e.querySelectorAll('.queue-item-name span')].map(x => x.textContent.trim()).join(' ') : null;
    }, n);
}

module.exports = { arquivo, estrada, areas, pontosLote, pontosLotes, item, nome, carregar, marcar, vista, areasEstrada, loteApp, doisLotes, selecionar, feicoes, dados, estilo };

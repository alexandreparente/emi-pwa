/* Dados de exemplo do EMIMap: as camadas de site/Dados/Camadas (LEIAME.md da pasta) e as preparações comuns dos roteiros */
const fs = require('fs'), path = require('path');
const pasta = path.join(__dirname, '../../../site/Dados/Camadas');
/** Feições de uma camada de exemplo */
const camada = n => JSON.parse(fs.readFileSync(path.join(pasta, n + '.geojson'), 'utf8')).features;
const arquivo = (nome, features) => ({ name: nome + '.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features })) });

const [estrada, areas, pontos, rio, lote, lotes] = ['estrada', 'areas', 'pontos-vistoria', 'rio', 'lote', 'lotes'].map(camada);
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
    await G.page.evaluate(n => [...document.querySelectorAll('.camada-item')].find(e => e.querySelector('.queue-item-name span').textContent.trim() === n).querySelector('[data-acao="editar"]').click(), n);
    await G.page.waitForSelector('#camada-dialog[open]');
    for (const [id, v] of [['camada-nome', novoNome], ['camada-cor', cor], ['camada-transp', transparencia], ['camada-largura', traco]]) if (v != null) await G.valor(id, v);
    await G.js('#camada-salvar');
    await G.espera(200);
}
async function vista(G, [lon, lat], zoom) {
    await G.page.evaluate(([x, y, z]) => __mapa.centrar([y, x], z), [lon, lat, zoom]);
    await G.espera(4500);   // blocos do mapa base
}
/** Abre com as camadas Pontos de vistoria, Áreas e Estrada; a Estrada fica selecionada */
async function areasEstrada(G, centro = [-34.8615, -7.1465], zoom = 15) {
    await carregar(G, { 'Pontos de vistoria': pontos, 'Áreas': areas, 'Estrada': estrada });
    await estilo(G, 'Pontos de vistoria', { cor: '#0c326f' });
    await estilo(G, 'Áreas', { cor: '#168821', transparencia: 70, traco: 2.5 });
    await estilo(G, 'Estrada', { cor: '#d11507', traco: 4 });
    await vista(G, centro, zoom);
}
/** Abre com Lote, Rio e APP 30 m (o buffer do rio); o Rio fica selecionado */
async function loteApp(G) {
    await carregar(G, { Lote: lote, Rio: rio });
    await marcar(G, 'Rio');
    await G.js('#abre-geo'); await G.js('#ferr-buffer');
    await G.valor('buffer-distancia', '30'); await G.js('#buffer-ok');
    await G.page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 3);
    await G.js('#abre-geo');
    await estilo(G, 'Rio (buffer)', { novoNome: 'APP 30 m', cor: '#168821', transparencia: 60, traco: 2.5 });
    await estilo(G, 'Lote', { cor: '#5c2d91', transparencia: 80, traco: 3 });
    await estilo(G, 'Rio', { cor: '#1f6fd6', traco: 4 });
    await marcar(G, 'Lote');
    await G.js('#abre-rotulos'); await G.js('#ferr-medidas'); await G.js('#abre-rotulos');
    await marcar(G, 'Rio');
    await vista(G, pontosLote.centro, 18);
}
/** Abre com a camada Lotes (um multipolígono), selecionada e com Rotular medidas ligado */
async function doisLotes(G) {
    await carregar(G, { Lotes: lotes });
    await estilo(G, 'Lotes', { cor: '#5c2d91', transparencia: 80, traco: 3 });
    await marcar(G, 'Lotes');
    await G.js('#abre-rotulos'); await G.js('#ferr-medidas'); await G.js('#abre-rotulos');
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
/** Abre o grupo Edição, se estiver fechado, e começa a edição da camada selecionada */
async function editar(G) {
    if (await G.page.getAttribute('#abre-edicao', 'aria-expanded') !== 'true') await G.clicar('#abre-edicao', 600);
    await G.clicar('#ferr-editar', 450);
}
/** Termina a edição pelo botão Editar (`botao`, por padrão o da barra de ferramentas) e responde Salvar à pergunta */
async function salvar(G, botao = '#ferr-editar') {
    await G.clicar(botao, 600);
    await G.clicar('.pergunta-dialog[open] .br-button:text-is("Salvar")', 500);
}
/** Texto da camada na lista ("Áreas 3 feições"), para conferir o resultado */
const feicoes = (G, n) => G.page.evaluate(n => {
    const e = [...document.querySelectorAll('.camada-item')].find(e => e.querySelector('.queue-item-name span').textContent.trim() === n);
    return e ? [...e.querySelectorAll('.queue-item-name span')].map(x => x.textContent.trim()).join(' ') : null;
}, n);

module.exports = { camada, arquivo, estrada, areas, pontos, pontosLote, pontosLotes, item, nome, carregar, marcar, vista, areasEstrada, loteApp, doisLotes, selecionar, editar, salvar, feicoes, dados, estilo };

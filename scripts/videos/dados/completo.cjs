/* Relatório e layout de exemplo com todos os elementos preenchidos (preparação dos vídeos de abertura e das capturas gerais).
 * Pessoas, processo e instituição fictícios; logotipos, os ícones dos aplicativos. */
const fotos = require('./fotos.cjs');
const { conjunto } = require('./layout.cjs');
const { galeria, ladrilho } = require('./logotipos.cjs');

const TIMBRE = 'Minha Instituição\nMinha Diretoria\nMinha Divisão';
const EQUIPE = [['Maria Exemplo da Silva', 'Engenheira Florestal'], ['João Modelo de Souza', 'Técnico em Geoprocessamento']];

async function logotipos(G, nomes) {
    await galeria(G);
    for (const nome of nomes) {
        await G.js('#logo-gallery-btn'); await G.espera(300);
        await G.page.click(ladrilho(nome)); await G.espera(300);
        await G.page.evaluate(() => { const d = document.getElementById('logo-gallery'); if (d.open) document.getElementById('logo-gallery-close').click(); });
        await G.js('#logo-add-btn'); await G.espera(300);
    }
}
async function responsaveis(G, local, equipe = EQUIPE) {
    await G.valor('resp-place', local); await G.valor('resp-date', '05/10/2026');
    for (const [nome, cargo] of equipe) { await G.valor('resp-name', nome); await G.valor('resp-role', cargo); await G.js('#resp-add'); await G.espera(250); }
    await G.page.evaluate(() => document.activeElement.blur());
}
const marcar = async (G, id, sim = true) => { if (await G.page.isChecked('#' + id) !== sim) await G.js(`label[for="${id}"]`); };

/** EMIPhoto: cabeçalho, mapa com as fotos numeradas, fotos e responsáveis */
async function relatorio(G) {
    await G.page.setInputFiles('#files-upload', fotos); await G.espera(2500);
    await logotipos(G, ['EMIPhoto']);
    await G.valor('timbre-text', TIMBRE); await G.valor('title-text', 'RELATÓRIO DE VISTORIA'); await G.valor('process-text', 'Processo nº 00000.000000/2026-00');
    for (const id of ['report-titles', 'report-section-numbers', 'report-sec-maps']) await marcar(G, id);
    await G.valor('report-layout', '2x3');
    await responsaveis(G, 'Município Exemplo');
    await G.js('#rp-zoom-reset'); await G.espera(4000);
}

/** EMILayout: A3 com duas imagens (NDVI e cor natural), dois logotipos, cabeçalho, dados, fontes, notas e responsável */
async function layout(G) {
    const p = G.page;
    await p.setInputFiles('#arquivo', conjunto()); await G.espera(1500);
    await logotipos(G, ['EMILayout', 'EMIMap']);
    await G.valor('modelo', 'a3-retrato-2-imagens'); await G.valor('timbre-text', TIMBRE); await G.valor('titulo', 'CARTA-IMAGEM\nÁrea de estudo');
    for (const [r, v] of [['Processo nº', '00000.000000/2026-00'], ['Interessado', 'Fazenda Exemplo'], ['Auto de infração nº', '000000']]) {
        await G.valor('dado-rotulo', r); await G.valor('dado-valor', v); await G.js('#dado-add'); await G.espera(250);
    }
    await G.valor('fonte-texto', 'Área, acesso e pontos: dados fictícios'); await G.js('#fonte-add'); await G.espera(250);
    await G.valor('notas-texto', 'Carta de demonstração, com dados fictícios.'); await G.espera(250);
    await responsaveis(G, 'Cristalina - GO', EQUIPE.slice(0, 1));   // o bloco do modelo comporta um nome
    await G.valor('stac-fonte', 'earth-search'); await G.espera(2500);
    for (const [i, v] of [['stac-de', '2026-07-01'], ['stac-ate', '2026-09-30'], ['stac-max', '10'], ['stac-nuvens', '8']]) await G.valor(i, v);
    await G.js('#stac-buscar'); await p.waitForSelector('.im-th-btn', { timeout: 60000, state: 'attached' }); await G.espera(1500);
    await G.js('.im-th-btn[data-i="3"]'); await p.waitForSelector('#im-lado .im-rec', { timeout: 60000, state: 'attached' }); await G.espera(1500);
    for (const nome of ['visual', 'NDVI']) {
        await p.evaluate(n => { const l = [...document.querySelectorAll('#im-lado label')].find(e => e.textContent.trim().startsWith(n)); const i = l.querySelector('input') || document.getElementById(l.htmlFor); if (!i.checked) l.click(); }, nome); await G.espera(300);
    }
    await G.js('#im-add'); await G.espera(600); await G.js('#im-close');
    await p.waitForFunction(() => /imagem carregada/.test(document.body.textContent), null, { timeout: 120000 }); await G.espera(6000);
}
module.exports = { relatorio, layout, marcar, TIMBRE, EQUIPE };

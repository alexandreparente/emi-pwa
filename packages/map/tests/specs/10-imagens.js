/* Camadas de imagem (Chromium): GeoTIFF (ortofoto) e GeoPDF gerado pelo próprio EMILayout (fixtures/), postos sobre o mapa base
 * e reprojetados ao Web Mercator pelo OpenLayers. Confere as cores dos blocos (metade azul e metade amarela do GeoTIFF; o mapa vermelho e a
 * margem branca da folha do GeoPDF), a georreferência (canto do quadro no terreno), a escolha do mapa num PDF com dois, o
 * recorte "só o mapa", o PDF sem georreferência, a ordem (imagens entre o mapa base e as camadas vetoriais, subir e descer
 * só entre as imagens), a transparência, a volta depois de recarregar (arquivo guardado no navegador) e a remoção. */
const path = require('path');
const { afirmar, mapaPronto } = require('../lib');
const { abrirMapa } = require('./01-carga');

const FIX = path.join(__dirname, '..', 'fixtures');
const GEOJSON = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { nome: 'P' }, geometry: { type: 'Point', coordinates: [-34.89, -7.11] } }] };

/** Cores ao longo da linha horizontal do centro do mapa, lidas dos blocos (canvas) da camada de imagem `id` */
const linhaCentral = (page, id) => page.evaluate((id) => {
    const m = document.getElementById('mapa').getBoundingClientRect(), y = m.y + m.height / 2;
    const camada = __camada('camada-' + id), pts = [];
    for (let x = Math.ceil(m.x); x < m.right; x += 2) pts.push([x, ...(__pixel(camada, x, y) || [0, 0, 0, 0])]);
    return pts;
}, id);

/** Espera os blocos desenharem e devolve a linha central e o trecho com imagem [esquerda, direita] */
async function amostrar(page, id) {
    let pts = [], antes = '', iguais = 0;
    for (let k = 0; k < 60 && iguais < 3; k++) {   // até a linha parar de mudar (todos os blocos desenhados)
        await page.waitForTimeout(250);
        pts = await linhaCentral(page, id);
        const agora = pts.map(p => p[4]).join();
        iguais = agora === antes && pts.some(p => p[4] > 0) ? iguais + 1 : 0;
        antes = agora;
    }
    const cheios = pts.filter(p => p[4] > 200);
    const esq = cheios.length ? cheios[0][0] : NaN, dir = cheios.length ? cheios[cheios.length - 1][0] : NaN;
    const em = (f) => { const x = esq + f * (dir - esq); return pts.reduce((a, p) => (Math.abs(p[0] - x) < Math.abs(a[0] - x) ? p : a)).slice(1); };
    return { pts, esq, dir, em };
}
const cor = ([r, g, b, a]) => (a < 30 ? 'transparente' : r > 200 && g < 60 && b < 60 ? 'vermelho' : r > 200 && g > 180 && b < 80 ? 'amarelo'
    : b > 200 && r < 60 ? 'azul' : r > 230 && g > 230 && b > 230 ? 'branco' : `rgba(${r},${g},${b},${a})`);

module.exports = {
    nome: 'Imagens: GeoTIFF e GeoPDF do EMILayout sobre o mapa (cores, georreferência, recorte, ordem, transparência, recarga, remoção)',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);
        const camadas = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return state.camadas.map(c => ({ id: c.id, nome: c.nome, tipo: c.tipo, imagem: c.imagem, transparencia: c.transparencia,
                z: __camada('camada-' + c.id)?.getZIndex() }));
        });
        const linhas = () => page.$$eval('.camada-item', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));

        // georreferência do GeoPDF (nucleo/geopdf/georref.js): o canto inferior esquerdo do quadro cai no canto do terreno
        const g = await page.evaluate(async () => {
            const { lerGeoPdf, transformacao } = await import('./js/nucleo/geopdf/georref.js');
            const { carregarPdfLib } = await import('./base/plataforma/catalogos/pdf-lib.js');
            const bytes = new Uint8Array(await (await fetch('tests/fixtures/geopdf-emilayout.pdf')).arrayBuffer());
            const info = await lerGeoPdf(await carregarPdfLib(), bytes);
            const q = info.quadros[0], t = transformacao(q, proj4, jsts);
            const ll = t.afim.direta([q.bbox[0], q.bbox[1]]), ur = t.afim.direta([q.bbox[2], q.bbox[3]]);
            return { n: info.quadros.length, paginas: info.paginas, nomes: info.quadros.map(q => q.nome), ll, ur, volta: t.daTerreno(t.paraTerreno([300, 200])) };
        });
        afirmar.ok(g.n === 2 && g.paginas === 2 && g.nomes.join() === 'Mapa 1,Mapa 2', 'dois mapas, um por página: ' + JSON.stringify(g.nomes));
        afirmar.perto(g.ll[0], 290000, 0.5, 'canto inferior esquerdo do quadro (E)'); afirmar.perto(g.ll[1], 9213000, 0.5, 'canto inferior esquerdo (N)');
        afirmar.perto(g.ur[0], 292000, 0.5, 'canto superior direito (E)'); afirmar.perto(g.ur[1], 9214500, 0.5, 'canto superior direito (N)');
        afirmar.ok(Math.hypot(g.volta[0] - 300, g.volta[1] - 200) < 1e-6, 'página → terreno → página volta ao ponto');

        // PDF sem georreferência: aviso, nenhuma camada
        await page.setInputFiles('#camadas-arquivo', path.join(FIX, 'sem-georref.pdf'));
        await page.waitForTimeout(800);
        afirmar.ok(/não tem georreferência/.test(await toast()) && (await camadas()).length === 0, 'PDF sem georreferência: ' + await toast());

        // GeoTIFF: metade esquerda azul, direita amarela
        await page.setInputFiles('#camadas-arquivo', path.join(FIX, 'ortofoto-teste.tif'));
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 1);
        let cs = await camadas();
        const tif = cs[0].id;
        afirmar.ok(cs[0].tipo === 'imagem' && cs[0].imagem.formato === 'tif', 'camada de imagem GeoTIFF');
        let a = await amostrar(page, tif);
        afirmar.ok(a.dir - a.esq > 200, `ortofoto enquadrada (${a.esq}…${a.dir})`);
        afirmar.igual([cor(a.em(0.25)), cor(a.em(0.75))], ['azul', 'amarelo'], 'cores da ortofoto (esquerda, direita)');
        afirmar.ok(/GeoTIFF/.test((await linhas())[0]), 'linha da lista: ' + (await linhas())[0]);

        // reprojeção pelo OpenLayers: um bloco todo dentro da ortofoto sai sem falhas entre os triângulos, e a divisa das cores fica
        // onde o proj4 a põe (a imagem está em UTM; tolerância de 1 pixel do bloco)
        const bloco = await page.evaluate(async () => {
            const { abrirFonte } = await import('./js/camadas/imagem.js'), { abrirTiff } = await import('./base/nucleo/raster/cog.js');
            const { DEF_MERCATOR, defDaImagem } = await import('./base/nucleo/raster/crs.js');
            const blob = await (await fetch('tests/fixtures/ortofoto-teste.tif')).blob();
            const im = await (await abrirTiff(blob)).getImage(0), [x0, y0, x1, y1] = im.getBoundingBox();
            const pr = proj4(defDaImagem({}, im.getGeoKeys()), DEF_MERCATOR), meio = pr.forward([(x0 + x1) / 2, (y0 + y1) / 2]), l = (x1 - x0) / 8;
            const bb = [meio[0] - l, meio[1] - l, meio[0] + l, meio[1] + l], LADO = 512;
            const cv = await (await abrirFonte(blob, { formato: 'tif' })).desenharBloco(bb, LADO);
            const d = cv.getContext('2d').getImageData(0, 0, LADO, LADO).data;
            let falhas = 0, desvio = 0;
            for (let i = 3; i < d.length; i += 4) if (d[i] < 255) falhas++;
            for (const lin of [10, 256, 500]) {
                let col = 0;
                while (col < LADO && d[(lin * LADO + col) * 4] < 128) col++;   // azul até a divisa; depois, amarelo
                const y = pr.inverse([meio[0], bb[3] - (lin + 0.5) / LADO * 2 * l])[1];
                desvio = Math.max(desvio, Math.abs(col - (pr.forward([(x0 + x1) / 2, y])[0] - bb[0]) / (2 * l) * LADO));
            }
            return { falhas, desvio };
        });
        afirmar.igual(bloco.falhas, 0, 'bloco sem falhas');
        afirmar.ok(bloco.desvio <= 1, `divisa das cores no lugar (desvio de ${bloco.desvio.toFixed(2)} px)`);

        // GeoPDF com dois mapas: pergunta qual; Mapa 1 (vermelho), folha inteira com a margem branca
        await page.setInputFiles('#camadas-arquivo', path.join(FIX, 'geopdf-emilayout.pdf'));
        await page.waitForSelector('.pergunta-dialog[open]');
        const opcoes = await page.$$eval('.pergunta-dialog[open] .br-button', bs => bs.map(b => b.textContent.trim()));
        afirmar.ok(opcoes.includes('Página 1 · Mapa 1') && opcoes.includes('Página 2 · Mapa 2'), 'escolha do mapa: ' + opcoes.join(' | '));
        await page.click('.pergunta-dialog[open] .br-button:has-text("Página 1 · Mapa 1")');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        cs = await camadas();
        const pdf = cs[0].id;
        afirmar.ok(cs[0].nome === 'geopdf-emilayout (Mapa 1)' && cs[0].imagem.formato === 'pdf' && cs[0].imagem.recorte === 'folha', 'GeoPDF no topo das imagens: ' + JSON.stringify(cs[0]));
        a = await amostrar(page, pdf);
        // folha A4 deitada (297 mm): o mapa vai de 20 a 220 mm; a margem direita, de 220 a 297
        afirmar.igual([cor(a.em(0.4)), cor(a.em(0.9))], ['vermelho', 'branco'], 'folha inteira: mapa vermelho e margem branca');
        afirmar.ok(/GeoPDF · Mapa 1 · folha inteira/.test((await linhas())[0]), 'linha da lista: ' + (await linhas())[0]);

        // só o mapa: a margem some (transparente), o mapa continua
        await page.click(`.camada-item:nth-child(1) .queue-item-edit`);
        await page.waitForSelector('#camada-dialog[open]');
        afirmar.ok(await page.isVisible('#camada-recorte-bloco') && await page.isHidden('#camada-padrao-bloco') && await page.isHidden('#camada-traco-bloco') && await page.isHidden('#camada-fill-campo') && await page.isHidden('#camada-rotulo-bloco') && await page.isVisible('#camada-transp-campo'), 'propriedades da imagem: nome, transparência e recorte, sem traço nem rótulo');
        afirmar.igual(await page.$$eval('#camada-dialog label', ls => ls.filter(l => l.offsetParent).map(l => l.textContent.trim())), ['Nome', 'Transparência (%)', 'Mostrar'], 'campos do GeoPDF');
        afirmar.ok(await page.isHidden('#camada-previa'), 'sem prévia de estilo na imagem');
        await page.evaluate(() => { const s = document.getElementById('camada-recorte'); s.value = 'mapa'; s.dispatchEvent(new Event('change', { bubbles: true })); });
        await page.click('#camada-salvar');
        await page.waitForTimeout(300);
        const larguraFolha = a.dir - a.esq;
        a = await amostrar(page, pdf);
        afirmar.ok(a.dir - a.esq < larguraFolha * 0.8, `só o mapa: mais estreito que a folha (${a.dir - a.esq} < ${larguraFolha})`);
        afirmar.igual(cor(a.em(0.5)), 'vermelho', 'só o mapa: o mapa continua');
        afirmar.ok(/só o mapa/.test((await linhas())[0]), 'linha da lista: ' + (await linhas())[0]);

        // camada vetorial: fica por cima das imagens; subir e descer só entre as imagens
        await page.setInputFiles('#camadas-arquivo', { name: 'pontos.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(GEOJSON)) });
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 3);
        cs = await camadas();
        afirmar.igual(cs.map(c => c.tipo), ['ponto', 'imagem', 'imagem'], 'vetorial no topo, imagens no fim da lista');
        afirmar.ok(cs[0].z > 400 && cs[1].z < 400 && cs[2].z < cs[1].z && cs[2].z > 200, 'painéis: vetorial > GeoPDF > GeoTIFF > mapa base: ' + cs.map(c => c.z));
        const desab = await page.$$eval('.camada-item', els => els.map(e => [...e.querySelectorAll('.queue-item-move')].slice(1, 3).map(b => b.disabled)));
        afirmar.igual(desab, [[true, true], [true, false], [false, true]], 'subir/descer: só entre as do mesmo grupo');
        await page.click('.camada-item:nth-child(2) .queue-item-move:nth-child(3)');   // desce o GeoPDF
        await page.waitForTimeout(200);
        cs = await camadas();
        afirmar.igual(cs.map(c => c.id), [cs[0].id, tif, pdf], 'GeoPDF abaixo da ortofoto');
        afirmar.ok(cs[1].z > cs[2].z && cs[1].z < 400, 'ortofoto por cima do GeoPDF: ' + cs.map(c => c.z));

        // rótulos por camada: na vetorial, os botões valem para ela e mostram o estado dela; na imagem, ficam inativos
        const botoesRotulo = () => page.evaluate(() => ['ferr-rotulos', 'ferr-medidas'].map(id => { const b = document.getElementById(id);
            return b.disabled ? 'inativo' : b.classList.contains('ativa') && b.getAttribute('aria-pressed') === 'true' ? 'ligado' : 'desligado'; }));
        await page.click('.camada-item:nth-child(1) .queue-item-name');
        await page.click('#ferr-grupo-rotulos');   // o grupo Rótulos: Rótulos das feições e Rotular medidas
        afirmar.igual(await botoesRotulo(), ['desligado', 'desligado'], 'camada vetorial selecionada: botões clicáveis, desligados');
        await page.click('#ferr-rotulos');
        afirmar.igual(await botoesRotulo(), ['ligado', 'desligado'], 'Rótulos ligado na camada');
        const flags = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas.map(c => [c.tipo, !!c.rotulos, !!c.medidas]));
        afirmar.igual((await flags())[0], ['ponto', true, false], 'estado guardado na camada');

        // imagem não se edita, não tem tabela, não se exporta nem tem rótulos
        await page.click('.camada-item:nth-child(2) .queue-item-name');
        await page.waitForTimeout(100);
        const selec = await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.selecionada);
        afirmar.igual(selec, tif, 'ortofoto selecionada na lista');
        const bloqueios = await page.evaluate(() => ['ferr-editar', 'tabela-abrir', 'exportar-geojson', 'exportar-kml'].map(id => document.getElementById(id).disabled));
        afirmar.igual(bloqueios, [true, true, true, true], 'imagem selecionada: sem edição, tabela e exportação (editar, tabela, GeoJSON, KML)');
        afirmar.igual(await botoesRotulo(), ['inativo', 'inativo'], 'imagem selecionada: rótulos inativos');

        // transparência 40% → opacidade 0,6
        await page.click('.camada-item:nth-child(2) .queue-item-edit');
        await page.waitForSelector('#camada-dialog[open]');
        afirmar.igual(await page.$$eval('#camada-dialog label', ls => ls.filter(l => l.offsetParent).map(l => l.textContent.trim())), ['Nome', 'Transparência (%)'], 'campos do GeoTIFF: nome e transparência');
        await page.fill('#camada-transp', '40');
        await page.click('#camada-salvar');
        await page.waitForTimeout(200);
        const op = await page.evaluate((id) => String(__camada('camada-' + id).getOpacity()), tif);
        afirmar.igual(op, '0.6', 'opacidade da ortofoto');

        // recarregar: as imagens voltam do navegador (arquivo guardado), com recorte e transparência
        await page.reload();
        await mapaPronto(page);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 3);
        cs = await camadas();
        afirmar.ok(cs[1].id === tif && cs[1].transparencia === 40 && cs[2].imagem.recorte === 'mapa', 'camadas de imagem restauradas: ' + JSON.stringify(cs.map(c => [c.nome, c.transparencia])));
        afirmar.ok(await page.evaluate(() => document.querySelector('.camada-item:nth-child(1)').classList.contains('active')), 'ao abrir, a primeira camada da lista fica selecionada');
        afirmar.igual(await botoesRotulo(), ['ligado', 'desligado'], 'o estado dos rótulos da camada volta ao recarregar');
        await page.click('.camada-item:nth-child(3) .queue-item-move:nth-child(4)');   // enquadra o GeoPDF
        a = await amostrar(page, pdf);
        afirmar.igual(cor(a.em(0.5)), 'vermelho', 'GeoPDF desenhado de novo depois de recarregar');

        // remover: some do mapa e o arquivo sai do navegador
        await page.click('.camada-item:nth-child(3) .queue-item-remove');
        await page.click('.pergunta-dialog[open] .br-button:has-text("Remover")');
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        const r = await page.evaluate(async (id) => {
            const { lerArquivo } = await import('./js/persistencia/arquivos.js');
            await new Promise(ok => setTimeout(ok, 200));
            return { arquivo: await lerArquivo(id), blocos: __camada('camada-' + id) ? 1 : 0 };
        }, pdf);
        afirmar.ok(!r.arquivo && r.blocos === 0, 'GeoPDF removido do mapa e do navegador: ' + JSON.stringify(r));
        afirmar.semErros(erros);
        await page.close();
    }
};

/* Carga (Chromium): o app abre sem erros, com o mapa (sem o zoom do Leaflet), a caixa de ferramentas em uma coluna,
 * a barra flutuante e a janela de Configurações; em tela pequena, a barra lateral se esconde, a caixa fica estreita e
 * a barra flutuante desce. */
const fs = require('fs'), path = require('path');
const { afirmar, RAIZ } = require('../lib');

async function abrirMapa(ctx, largura, altura) {
    const page = await ctx.browser.newPage({ viewport: { width: largura, height: altura }, hasTouch: largura < 992 });
    const erros = [];
    page.on('pageerror', e => erros.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_NAME|ERR_INTERNET|Failed to load resource/.test(m.text())) erros.push(m.text()); });
    await page.goto(ctx.url + '/app.html');
    await page.waitForSelector('.leaflet-container');
    await page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0);
    return { page, erros };
}

module.exports = {
    nome: 'Carga: mapa, caixa de ferramentas, barra flutuante e Configurações, em tela grande e pequena',
    abrirMapa,
    async run(ctx) {
        const v = JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.webmanifest'), 'utf8')).version;
        afirmar.ok(fs.readFileSync(path.join(RAIZ, 'app.html'), 'utf8').includes('Versão ' + v), 'versão do manifesto no app.html');

        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const r = await page.evaluate(() => {
            const caixa = document.querySelector('.caixa-ferramentas').getBoundingClientRect();
            const botoes = [...document.querySelectorAll('.caixa-ferramentas .ferramenta')].map(b => b.getBoundingClientRect());
            return {
                zoomLeaflet: !!document.querySelector('.leaflet-control-zoom'), versao: document.querySelector('.brand-sub').textContent,
                n: botoes.length, coluna: botoes.every(b => Math.abs(b.x - botoes[0].x) < 1), quadrados: botoes.every(b => Math.abs(b.width - b.height) < 1),
                direita: (() => { const mb = document.getElementById('mapa-base-btn').getBoundingClientRect(), zb = document.querySelector('.mapa-flutuante').getBoundingClientRect(),
                    m = document.getElementById('mapa').getBoundingClientRect();
                    return caixa.right === innerWidth && caixa.left >= m.right && zb.right < mb.left && Math.abs(zb.top - mb.top) < 1 && Math.abs(zb.height - mb.height) < 1
                        && getComputedStyle(document.getElementById('caixa-alternar')).display === 'none'; })(),
                ativa: [...document.querySelectorAll('.ferramenta.ativa[data-ferramenta]')].map(b => b.dataset.ferramenta),
                ordem: [...document.querySelectorAll('.caixa-ferramentas .ferramenta')].slice(0, 4).map(b => b.id),
                inativas: [...document.querySelectorAll('.caixa-ferramentas .ferramenta')].filter(b => b.disabled).map(b => b.id),
                titulos: [...document.querySelectorAll('.caixa-ferramentas .ferramenta')].every(b => b.title && b.getAttribute('aria-label')),
                base: (document.querySelector('#mapa-base-menu [aria-checked="true"]') || {}).dataset?.base, naBarra: !!document.querySelector('.sidebar #mapa-base, .sidebar .mapa-base'), gps: document.getElementById('gps-texto').textContent,
            };
        });
        afirmar.ok(!r.zoomLeaflet, 'sem o controle de zoom do Leaflet');
        afirmar.igual(r.versao, 'Versão ' + v, 'versão no cabeçalho');
        afirmar.ok(r.n === 17 && r.coluna && r.quadrados && r.direita, 'caixa de ferramentas: 17 botões quadrados em uma coluna fixa à direita, sem o botão de recolher; zoom e Mapa base em linha, na mesma altura');
        afirmar.ok(r.titulos, 'cada ferramenta tem dica e nome acessível');
        afirmar.igual(r.ativa, ['pan'], 'ao abrir, a ferramenta é o Pan');
        afirmar.igual(r.ordem, ['ferr-adicionar', 'ferr-pan', 'ferr-selecionar', 'ferr-editar'], 'Pan, Selecionar e Editar, nessa ordem, depois de Adicionar camada');
        afirmar.igual(r.inativas.length, 13, 'sem camada em edição nem selecionada, só Adicionar camada, Pan, Selecionar e a trilha ficam ativos (os rótulos esperam uma camada): ' + r.inativas.join(', '));
        afirmar.ok(!(await page.$('#camada-nome:not(#camada-dialog *)')) && !(await page.$('.sidebar #camada-adicionar')), 'sem os campos de criar camada na barra lateral');
        afirmar.ok(r.base === 'osm' && !r.naBarra, 'mapa base padrão, fora da barra lateral');
        const semCamada = () => page.evaluate(() => ({ tabela: document.getElementById('tabela-abrir').disabled, ident: document.getElementById('identificar-abrir').disabled,
            dica: document.getElementById('tabela-dica').hidden ? '' : document.getElementById('tabela-dica').textContent }));
        const s0 = await semCamada();
        afirmar.ok(s0.tabela && s0.ident && /^Carregue ou crie uma camada/.test(s0.dica), 'sem camada: Tabela e Identificar inativos, com a dica de carregar ou criar: ' + JSON.stringify(s0));
        // mapa base: botão no canto do mapa, menu com os mapas base; escolher troca os blocos
        await page.click('#mapa-base-btn');
        await page.waitForSelector('#mapa-base-menu:not([hidden])');
        const bases = await page.evaluate(() => [...document.querySelectorAll('#mapa-base-menu .br-item')].map(b => b.dataset.base));
        afirmar.ok(bases.length >= 1 && bases[0] === 'osm', 'lista de mapas base: ' + bases.join(', '));
        const outra = bases[bases.length - 1];
        await page.click(`#mapa-base-menu .br-item[data-base="${outra}"]`);
        const troca = await page.evaluate(() => ({ menu: document.getElementById('mapa-base-menu').hidden, marcado: document.querySelector('#mapa-base-menu [aria-checked="true"]').dataset.base,
            blocos: document.querySelectorAll('.leaflet-tile-pane .leaflet-layer').length }));
        afirmar.ok(troca.menu && troca.marcado === outra && troca.blocos === 1, 'mapa base escolhido no menu: ' + JSON.stringify(troca));
        afirmar.igual(r.gps, 'GPS desligado.', 'rodapé do GPS');
        // Adicionar camada (caixa de ferramentas): janela com Nome e Tipo; Cancelar não cria; OK cria a camada já em edição
        await page.click('#ferr-adicionar');
        await page.waitForSelector('#camada-nova-dialog[open]');
        await page.click('#camada-nova-dialog .br-button.secondary');
        afirmar.ok(!(await page.$('.camada-item')), 'Cancelar não cria camada');
        await page.click('#ferr-adicionar');
        await page.fill('#camada-nova-nome', 'Cercas');
        afirmar.igual(await page.evaluate(() => [...document.querySelectorAll('#camada-nova-tipo .br-radio input')].map(r => r.value + (r.checked ? '*' : ''))), ['poligono*', 'linha', 'ponto'], 'Tipo em radio, Polígono marcado');
        await page.click('label[for="camada-nova-tipo-linha"]');
        await page.click('#camada-nova-ok');
        await page.waitForSelector('.camada-em-edicao');
        const ed = await page.evaluate(() => ({ ativa: document.querySelector('.ferramenta.ativa[data-ferramenta]').id, inativas: [...document.querySelectorAll('.caixa-ferramentas .ferramenta')].filter(b => b.disabled).map(b => b.id), nome: document.querySelector('.camada-item').innerText }));
        afirmar.igual(ed.ativa, 'ferr-linha', 'camada de linhas vazia: começa em Desenhar linha');
        const s1 = await semCamada();
        afirmar.ok(!s1.tabela && !s1.ident && s1.dica === '', 'camada vetorial selecionada: Tabela e Identificar ativos, sem a dica: ' + JSON.stringify(s1));
        afirmar.igual(ed.inativas.sort(), ['ferr-desfazer', 'ferr-dividir', 'ferr-excluir', 'ferr-poligono', 'ferr-ponto', 'ferr-refazer', 'ferr-salvar', 'ferr-unir'], 'na camada de linhas, polígono, ponto, dividir e unir ficam inativos');
        afirmar.ok(await page.evaluate(() => document.getElementById('ferr-editar').getAttribute('aria-pressed') === 'true' && getComputedStyle(document.querySelector('#ferr-linha .icone')).maskImage.includes('vector-line.svg')), 'Editar ligado; Desenhar linha com o ícone vector-line');
        afirmar.ok(/Cercas/.test(ed.nome) && /Camada em edição/.test(ed.nome) && !/feições/.test(ed.nome), 'linha da camada: ' + ed.nome);
        afirmar.ok(await page.isDisabled('.camada-em-edicao .queue-item-move[aria-label="Ocultar"], .camada-em-edicao .queue-item-move[title^="Camada em edição"]'), 'olho inativo na camada em edição');
        afirmar.ok(!(await page.$('.camada-opacidade')), 'sem a opacidade na lista');
        await page.click('#ferr-selecionar');
        afirmar.igual(await page.evaluate(() => document.querySelector('.ferramenta.ativa[data-ferramenta]').id), 'ferr-selecionar', 'ferramenta ativa destacada');
        await page.click('#ferr-linha');
        await page.keyboard.press('Escape');
        afirmar.igual(await page.evaluate(() => document.querySelector('.ferramenta.ativa[data-ferramenta]').id), 'ferr-selecionar', 'Esc volta a Selecionar');
        await page.click('#ferr-editar');   // sem mudança: sai sem perguntar
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        afirmar.igual(await page.evaluate(() => [...document.querySelectorAll('.ferramenta.ativa[data-ferramenta]')].map(b => b.id)), ['ferr-selecionar'], 'fora da edição, Selecionar continua (Pan e Selecionar valem sem edição)');
        await page.click('#ferr-pan');
        afirmar.igual(await page.evaluate(() => [...document.querySelectorAll('.ferramenta.ativa[data-ferramenta]')].map(b => b.id)), ['ferr-pan'], 'Pan e Selecionar: um exclui o outro');
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        afirmar.ok(await page.isVisible('#pref-coordenadas + .br-select, #settings-panel-geral .br-select'), 'Configurações > Geral');
        await page.click('#settings-tab-rotulos');
        afirmar.igual(await page.evaluate(() => [...document.querySelectorAll('#settings-panel-rotulos input[type=checkbox]')].filter(c => c.checked).map(c => c.id)),
            ['rot-poligono-area', 'rot-linha-segmento', 'rot-ponto-numero'], 'Configurações > Rótulos: padrão');
        await page.click('#settings-close');
        await page.click('#help-btn');
        await page.waitForSelector('#help-dialog[open]');
        await page.click('#help-close');
        afirmar.semErros(erros);
        await page.close();

        const p2 = await abrirMapa(ctx, 400, 800);
        const pg = p2.page;
        const s = await pg.evaluate(() => {
            const barra = document.querySelector('.mapa-flutuante').getBoundingClientRect();
            const mapa = document.getElementById('mapa').getBoundingClientRect(), lateral = document.querySelector('.sidebar');
            const base = document.getElementById('mapa-base-btn').getBoundingClientRect(), alternar = document.getElementById('caixa-alternar').getBoundingClientRect();
            return { caixa: getComputedStyle(document.querySelector('.caixa-ferramentas')).display, lateral: getComputedStyle(lateral).visibility,
                botaoAoLado: alternar.left > base.right && Math.abs(alternar.top - base.top) < 1 && mapa.right === innerWidth,
                abas: getComputedStyle(document.querySelector('.painel-abas')).display,
                barraEmbaixo: barra.bottom > mapa.bottom - 40, barraNoMeio: Math.abs((barra.left + barra.right) / 2 - (mapa.left + mapa.right) / 2) < 2 };
        });
        afirmar.igual(s.caixa, 'none', 'caixa de ferramentas recolhida em tela pequena');
        afirmar.ok(s.botaoAoLado, 'botão da caixa à direita do mapa base, e o mapa até a borda');
        afirmar.igual(s.lateral, 'hidden', 'barra lateral oculta em tela pequena');
        afirmar.igual(s.abas, 'none', 'abas da barra ocultas com ela fechada');
        afirmar.ok(s.barraEmbaixo && s.barraNoMeio, 'barra flutuante no meio da base do mapa');
        // caixa de ferramentas: liga, flutua abaixo do botão, desliga
        await pg.click('#caixa-alternar');
        const cx = await pg.evaluate(() => {
            const c = document.querySelector('.caixa-ferramentas').getBoundingClientRect(), b = document.getElementById('caixa-alternar').getBoundingClientRect();
            return { abaixo: c.top > b.bottom && c.right === b.right && c.width <= 48, cabe: c.bottom <= document.getElementById('mapa').getBoundingClientRect().bottom,
                pressionado: document.getElementById('caixa-alternar').getAttribute('aria-pressed') };
        });
        afirmar.ok(cx.abaixo && cx.cabe && cx.pressionado === 'true', 'caixa aberta abaixo do botão: ' + JSON.stringify(cx));
        await pg.click('#ferr-adicionar');
        await pg.waitForSelector('#camada-nova-dialog[open]');
        await pg.fill('#camada-nova-nome', 'Abas');
        await pg.click('#camada-nova-ok');
        await pg.click('#caixa-alternar');
        afirmar.igual(await pg.evaluate(() => getComputedStyle(document.querySelector('.caixa-ferramentas')).display), 'none', 'caixa recolhida de novo');
        await pg.mouse.move(150, 400);
        const cor = await pg.evaluate(() => {
            const fundo = (id) => getComputedStyle(document.getElementById(id)).backgroundColor;
            // :hover dos botões de alternância só dentro de @media (hover: hover): no toque ele fica preso depois do toque
            const soltos = [];
            const ver = (regras, dentroHover) => [...regras].forEach(r => {
                if (r.selectorText) { if (/\.(caixa-alternar|painel-aba|mapa-base-btn)[^,]*:hover/.test(r.selectorText) && !dentroHover) soltos.push(r.selectorText); }
                else if (r.cssRules) ver(r.cssRules, dentroHover || /hover:\s*hover/.test(r.conditionText || ''));
            });
            [...document.styleSheets].forEach(f => { try { ver(f.cssRules, false); } catch { /* outra origem */ } });
            return { desligado: fundo('caixa-alternar'), base: fundo('mapa-base-btn'), pressionado: document.getElementById('caixa-alternar').getAttribute('aria-pressed'), soltos };
        });
        afirmar.ok(cor.desligado === cor.base && cor.pressionado === 'false', 'botão da caixa desligado com a cor do Mapa base: ' + JSON.stringify(cor));
        afirmar.igual(cor.soltos, [], ':hover dos botões de alternância só com mouse');
        // barra lateral: Recolher + três abas; uma por vez; a última volta ao abrir
        await pg.click('.painel-alternar');
        await pg.waitForFunction(() => document.querySelector('.sidebar').classList.contains('aberta'));
        const vis = () => pg.evaluate(() => ['.drop-btn', '#tabela', '#identificar'].filter(q => { const e = document.querySelector(q); return e && !e.hidden && e.getClientRects().length; }));
        afirmar.igual(await pg.evaluate(() => [...document.querySelectorAll('.painel-aba')].map(b => b.dataset.parte + (b.classList.contains('ativa') ? '*' : ''))),
            ['camadas*', 'tabela', 'identificar'], 'abas, Camadas ativa');
        afirmar.igual(await vis(), ['.drop-btn'], 'aba Camadas');
        await pg.click('.painel-aba[data-parte="tabela"]');
        afirmar.igual(await vis(), ['#tabela'], 'aba Tabela');
        await pg.click('.painel-aba[data-parte="identificar"]');
        afirmar.igual(await vis(), ['#identificar'], 'aba Identificar');
        await pg.click('.painel-alternar');
        await pg.click('.painel-alternar');
        afirmar.igual(await pg.evaluate(() => document.querySelector('.painel-aba.ativa').dataset.parte), 'identificar', 'ao abrir, a última aba');
        // arrastar para a esquerda fecha
        await pg.waitForTimeout(350);   // a barra termina de entrar (transição de 0,2 s)
        const cdp = await pg.context().newCDPSession(pg);
        const toque = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 400 }] });
        await toque('touchStart', 300);
        for (const x of [270, 230, 190, 150]) await toque('touchMove', x);
        await toque('touchEnd');
        await pg.waitForTimeout(100);
        afirmar.ok(!(await pg.evaluate(() => document.querySelector('.sidebar').classList.contains('aberta'))), 'arrastar para a esquerda fecha a barra');
        afirmar.semErros(p2.erros);
        await p2.page.close();

        // posição do GPS no mapa: o ícone location-crosshairs
        const p3 = await ctx.browser.newPage({ viewport: { width: 1000, height: 700 }, permissions: ['geolocation'], geolocation: { latitude: -7.1, longitude: -34.9, accuracy: 5 } });
        await p3.goto(ctx.url + '/app.html');
        await p3.waitForSelector('.leaflet-container');
        await p3.click('#mapa-posicao');
        await p3.waitForSelector('.leaflet-gps-pane .marca-gps .icone-location-crosshairs');
        afirmar.ok(/±5,0 m/.test(await p3.innerText('#gps-texto')), 'GPS ligado: ' + await p3.innerText('#gps-texto'));
        await p3.close();
    }
};

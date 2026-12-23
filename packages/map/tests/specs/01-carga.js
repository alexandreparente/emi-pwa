/* Carga (Chromium): o app abre sem erros, com o mapa (sem o zoom do Leaflet), a caixa de ferramentas em uma coluna,
 * a barra flutuante e a janela de Configurações; em tela pequena, a barra lateral se esconde, a caixa fica recolhida (entra pela direita, como a barra lateral) e
 * a barra flutuante desce. */
const fs = require('fs'), path = require('path');
const { afirmar, RAIZ } = require('../lib');

/** Abre o app numa página nova (navegador limpo: dicas desligadas); { dicas: true } liga Habilitar dicas nesta página */
async function abrirMapa(ctx, largura, altura, { dicas = false, antes = null } = {}) {
    const page = await ctx.browser.newPage({ viewport: { width: largura, height: altura }, hasTouch: largura < 992, reducedMotion: 'reduce' });   // sem as animações dos grupos da caixa (spec 34 confere a animação)
    if (antes) await antes(page);   // ex.: page.addInitScript, antes de abrir o aplicativo
    const erros = [];
    page.on('pageerror', e => erros.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_NAME|ERR_INTERNET|Failed to load resource/.test(m.text())) erros.push(m.text()); });
    await page.goto(ctx.url + '/app.html');
    await page.waitForSelector('.leaflet-container');
    await page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0);
    if (dicas) await page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); state.preferencias.dicas = true; });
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
            const card = document.querySelector('.caixa-ferramentas'), caixa = card.getBoundingClientRect();
            const botoes = [...document.querySelectorAll('.caixa-ferramentas .botao-ferramenta')].filter(b => b.checkVisibility({ visibilityProperty: true })).map(b => b.getBoundingClientRect());
            return {
                zoomLeaflet: !!document.querySelector('.leaflet-control-zoom'), versao: document.querySelector('.brand-sub').textContent,
                n: botoes.length, coluna: botoes.every(b => Math.abs(b.x - botoes[0].x) < 1), quadrados: botoes.every(b => Math.abs(b.width - b.height) < 1),
                direita: (() => { const pq = document.getElementById('pesquisa').getBoundingClientRect(), zb = document.querySelector('.mapa-flutuante').getBoundingClientRect(),
                    zbb = document.querySelector('.mapa-flutuante .toolbar-btn').getBoundingClientRect(), m = document.getElementById('mapa').getBoundingClientRect();
                    return m.right === innerWidth && Math.abs(caixa.right - (m.right - 14)) < 1 && Math.abs(caixa.top - zb.top) < 1 && zb.right < caixa.left && pq.right < zb.left && Math.abs(pq.left - (m.left + 14)) < 1
                        && Math.abs(zb.top - pq.top) < 1 && Math.abs(zb.height - pq.height) < 1 && zbb.top > zb.top && zbb.bottom < zb.bottom; })(),
                pesquisa: (() => { const e = getComputedStyle(document.getElementById('pesquisa'));
                    return { classe: document.getElementById('pesquisa').classList.contains('barra-flutuante'), raio: e.borderTopLeftRadius, lupa: document.getElementById('pesquisa-menu-busca').disabled,
                        nome: document.getElementById('pesquisa-nome').textContent, botaoBase: !!document.getElementById('mapa-base-btn') }; })(),
                faixa: (() => { const e = getComputedStyle(card), m = document.getElementById('mapa').getBoundingClientRect(), b = getComputedStyle(card.querySelector('.botao-ferramenta'));
                    const z = getComputedStyle(document.querySelector('.mapa-flutuante'));
                    return card.classList.contains('barra-flutuante') && e.backgroundColor === 'rgb(255, 255, 255)' && e.boxShadow !== 'none' && parseFloat(e.paddingTop) > 0
                        && z.backgroundColor === e.backgroundColor && z.boxShadow === e.boxShadow && b.borderTopWidth === '0px' && b.backgroundColor === 'rgba(0, 0, 0, 0)' && e.position === 'absolute' && caixa.bottom < m.bottom && card.scrollHeight <= card.clientHeight; })(),
                adicionar: (() => { const b = document.getElementById('ferr-adicionar').getBoundingClientRect(), i = document.querySelector('#ferr-adicionar .icone').getBoundingClientRect();
                    return i.width / b.width; })(),
                ativa: [...document.querySelectorAll('.botao-ferramenta.ativa[data-ferramenta]')].map(b => b.dataset.ferramenta),
                ordem: [...document.querySelectorAll('.caixa-ferramentas .botao-ferramenta')].filter(b => b.checkVisibility({ visibilityProperty: true })).map(b => b.id),
                inativas: [...document.querySelectorAll('.caixa-ferramentas .botao-ferramenta')].filter(b => b.checkVisibility({ visibilityProperty: true })).filter(b => b.disabled).map(b => b.id),
                desenho: ['poligono', 'linha', 'ponto'].filter(t => document.getElementById('ferr-' + t).checkVisibility({ visibilityProperty: true })),
                titulos: [...document.querySelectorAll('.caixa-ferramentas .botao-ferramenta')].every(b => b.title && b.getAttribute('aria-label')),
                base: document.getElementById('mapa').dataset.mapaBase, gps: (() => { const c = document.getElementById('gps-switch'), x = c.closest('.gps-chave'); return { ligado: c.checked, rotulo: x.querySelector('label').textContent, dica: x.title.split('\n')[0], texto: !!document.getElementById('gps-texto') }; })(),
            };
        });
        afirmar.ok(!r.zoomLeaflet, 'sem o controle de zoom do Leaflet');
        afirmar.igual(r.versao, 'Versão ' + v, 'versão no cabeçalho');
        afirmar.ok(r.n === 6 && r.coluna && r.quadrados && r.direita, 'caixa de ferramentas: 6 botões quadrados (sem camada em edição, sem as ferramentas de edição) em uma coluna à direita, na linha da barra de zoom (à esquerda dela), e o mapa até a borda; barra de pesquisa e barra de zoom em linha, com o mesmo topo e a mesma altura');
        afirmar.igual(r.pesquisa, { classe: true, raio: '4px', lupa: true, nome: 'Nenhuma camada selecionada', botaoBase: false }, 'barra de pesquisa (.barra-flutuante, cantos de 4 px) sem camada: lupa inativa; sem o botão Mapa base');
        afirmar.ok(r.faixa, 'caixa e barra de zoom: botões do DS sem superfície (sem borda, fundo transparente) dentro de uma barra com o contorno dos cards, flutuando sobre o mapa, sem rolar');
        afirmar.ok(r.adicionar > 0.7, 'Adicionar camada: o círculo ocupa quase todo o botão (' + r.adicionar.toFixed(2) + ')');
        afirmar.ok(r.titulos, 'cada ferramenta tem dica e nome acessível');
        afirmar.igual(r.ativa, [], 'ao abrir, nenhuma ferramenta ligada (Selecionar desligado: o mapa só se move)');
        afirmar.igual(r.ordem, ['ferr-adicionar', 'ferr-selecionar', 'ferr-editar', 'ferr-ferramentas', 'ferr-trilha', 'ferr-grupo-rotulos'], 'ordem da caixa fora da edição: Adicionar camada, Selecionar, Editar, Ferramentas, Gravar trilha e Rótulos (grupos fechados)');
        afirmar.igual(r.desenho, [], 'sem camada em edição, nenhum botão de desenho');
        afirmar.igual(r.inativas.sort(), ['ferr-editar'], 'sem camada em edição nem selecionada, só Editar fica inativo (espera uma camada): ' + r.inativas.join(', '));
        afirmar.ok(!(await page.$('#camada-nome:not(#camada-dialog *)')) && !(await page.$('.sidebar #camada-adicionar')), 'sem os campos de criar camada na barra lateral');
        afirmar.igual(r.base, 'osm', 'mapa base padrão');
        const semCamada = () => page.evaluate(() => ({ tabela: document.getElementById('tabela-abrir').disabled, ident: document.getElementById('identificar-abrir').disabled,
            dica: document.getElementById('tabela-dica').hidden ? '' : document.getElementById('tabela-dica').textContent }));
        const s0 = await semCamada();
        afirmar.ok(s0.tabela && s0.ident && /^Carregue ou crie uma camada/.test(s0.dica), 'sem camada: Tabela e Identificar inativos, com a dica de carregar ou criar: ' + JSON.stringify(s0));
        // mapa base: aba de Configurações com a lista (o do aplicativo com cadeado), o cadastro e a escolha; o mapa troca na hora
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('#settings-tab-mapabase');
        const lista = () => page.evaluate(() => ({ itens: [...document.querySelectorAll('#settings-mapabase-list .queue-item')].map(i => i.querySelector('.queue-item-name').textContent + (i.classList.contains('active') ? '*' : '') + (i.classList.contains('is-fixed') ? '🔒' : '')),
            contagem: document.getElementById('settings-mapabase-count').textContent, msg: document.getElementById('settings-mapabase-msg').textContent, base: document.getElementById('mapa').dataset.mapaBase,
            blocos: document.querySelectorAll('.leaflet-tile-pane .leaflet-layer').length, url: (document.querySelector('.leaflet-tile-pane img') || {}).src || '' }));
        afirmar.igual((await lista()).itens, ['OpenStreetMap*🔒'], 'aba Mapa base: OpenStreetMap em uso, do aplicativo');
        await page.fill('#settings-mapabase-nome', 'Teste');
        await page.fill('#settings-mapabase-url', 'http://exemplo.org/{z}/{x}/{y}.png');
        await page.click('#settings-mapabase-add');
        afirmar.ok(/https/.test((await lista()).msg), 'endereço sem https recusado: ' + (await lista()).msg);
        await page.fill('#settings-mapabase-url', 'https://{s}.exemplo.org/blocos/{z}/{x}/{y}.png');
        await page.fill('#settings-mapabase-credito', '© Exemplo');
        await page.click('#settings-mapabase-add');
        let l = await lista();
        afirmar.ok(l.itens.join() === 'OpenStreetMap🔒,Teste*' && l.contagem === 'Mapas base (2)' && /^u-/.test(l.base) && l.blocos === 1 && /exemplo\.org\/blocos/.test(l.url), 'cadastrado e em uso; o mapa trocou: ' + JSON.stringify(l));
        afirmar.ok(await page.evaluate(() => document.querySelector('.leaflet-control-attribution').textContent.includes('© Exemplo')), 'crédito do mapa base cadastrado no mapa');
        await page.click('#settings-mapabase-list .queue-item:first-child');
        l = await lista();
        afirmar.ok(l.itens.join() === 'OpenStreetMap*🔒,Teste' && l.base === 'osm' && /openstreetmap/.test(l.url), 'tocar no item o põe em uso: ' + JSON.stringify(l));
        await page.click('#settings-mapabase-list .queue-item:nth-child(2)');
        await page.click('#settings-mapabase-list .queue-item:nth-child(2) .queue-item-remove');
        await page.click('.pergunta-dialog[open] .br-button.primary');
        await page.waitForFunction(() => document.getElementById('settings-mapabase-count').textContent === 'Mapas base (1)');
        l = await lista();
        afirmar.ok(l.itens.join() === 'OpenStreetMap*🔒' && l.base === 'osm', 'excluir o em uso volta o padrão: ' + JSON.stringify(l));
        await page.click('#settings-close');
        afirmar.igual(r.gps, { ligado: false, rotulo: 'GPS', dica: 'GPS desligado', texto: false }, 'rodapé: switch GPS desligado, sem o texto da posição');
        // Adicionar camada (caixa de ferramentas): janela com Nome e Tipo; Cancelar não cria; OK cria a camada já em edição
        if (!(await page.isVisible('#ferr-nova'))) await page.click('#ferr-adicionar');   // Adicionar camada > Nova camada
        await page.click('#ferr-nova');
        await page.waitForSelector('#camada-nova-dialog[open]');
        await page.click('#camada-nova-dialog .br-button.secondary');
        afirmar.ok(!(await page.$('.camada-item')), 'Cancelar não cria camada');
        if (!(await page.isVisible('#ferr-nova'))) await page.click('#ferr-adicionar');   // Adicionar camada > Nova camada
        await page.click('#ferr-nova');
        await page.fill('#camada-nova-nome', 'Cercas');
        afirmar.igual(await page.evaluate(() => [...document.querySelectorAll('#camada-nova-tipo .br-radio input')].map(r => r.value + (r.checked ? '*' : ''))), ['poligono*', 'linha', 'ponto'], 'Tipo em radio, Polígono marcado');
        await page.click('label[for="camada-nova-tipo-linha"]');
        await page.click('#camada-nova-ok');
        await page.waitForSelector('.camada-em-edicao');
        const ed = await page.evaluate(() => ({ ativa: document.querySelector('.botao-ferramenta.ativa[data-ferramenta]').id, inativas: [...document.querySelectorAll('.caixa-ferramentas .botao-ferramenta')].filter(b => b.checkVisibility({ visibilityProperty: true })).filter(b => b.disabled).map(b => b.id), desenho: ['poligono', 'linha', 'ponto'].filter(t => !document.getElementById('ferr-' + t).hidden), nome: document.querySelector('.camada-item').innerText }));
        afirmar.igual(ed.ativa, 'ferr-linha', 'camada de linhas vazia: começa em Desenhar linha');
        const s1 = await semCamada();
        afirmar.ok(!s1.tabela && !s1.ident && s1.dica === '', 'camada vetorial selecionada: Tabela e Identificar ativos, sem a dica: ' + JSON.stringify(s1));
        afirmar.igual(ed.desenho, ['linha'], 'na camada de linhas, só o botão Desenhar linha');
        afirmar.igual(ed.inativas.sort(), ['ferr-colar', 'ferr-copiar', 'ferr-desfazer', 'ferr-dividir', 'ferr-excluir', 'ferr-refazer', 'ferr-salvar', 'ferr-separar', 'ferr-sobrepostas', 'ferr-unir', 'ferr-vertice'], 'na camada de linhas, polígono e ponto ficam inativos (camada vazia: sem Centroide nem Buffer; sem feição copiada, sem Colar feição; Dividir, Unir e Excluir vértice esperam uma linha selecionada; Separar, uma feição múltipla)');
        afirmar.ok(await page.evaluate(() => document.getElementById('ferr-editar').getAttribute('aria-pressed') === 'true' && getComputedStyle(document.querySelector('#ferr-linha .icone')).maskImage.includes('vector-line.svg')), 'Editar ligado; Desenhar linha com o ícone vector-line');
        afirmar.ok(/Cercas/.test(ed.nome) && /Camada em edição/.test(ed.nome) && !/feições/.test(ed.nome), 'linha da camada: ' + ed.nome);
        afirmar.ok(await page.isDisabled('.camada-em-edicao .queue-item-move[aria-label="Ocultar"], .camada-em-edicao .queue-item-move[title^="Camada em edição"]'), 'olho inativo na camada em edição');
        afirmar.ok(!(await page.$('.camada-opacidade')), 'sem a opacidade na lista');
        await page.click('#ferr-selecionar');
        afirmar.igual(await page.evaluate(() => document.querySelector('.botao-ferramenta.ativa[data-ferramenta]').id), 'ferr-selecionar', 'ferramenta ativa destacada');
        await page.click('#ferr-linha');
        await page.keyboard.press('Escape');
        afirmar.igual(await page.evaluate(() => document.querySelector('.botao-ferramenta.ativa[data-ferramenta]').id), 'ferr-selecionar', 'Esc volta a Selecionar');
        await page.click('#ferr-editar');   // sem mudança: sai sem perguntar
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        afirmar.igual(await page.evaluate(() => [...document.querySelectorAll('.botao-ferramenta.ativa[data-ferramenta]')].map(b => b.id)), ['ferr-selecionar'], 'fora da edição, Selecionar continua (vale sem edição)');
        await page.click('#ferr-selecionar');
        afirmar.igual(await page.evaluate(() => [...document.querySelectorAll('.botao-ferramenta.ativa[data-ferramenta]')].map(b => b.id)), [], 'Selecionar liga e desliga: tocar de novo desliga (o mapa só se move)');
        await page.click('#settings-btn');
        await page.waitForSelector('#settings-dialog[open]');
        await page.click('#settings-tab-unidades');
        afirmar.ok(await page.isVisible('#pref-coordenadas + .br-select, #settings-panel-unidades .br-select'), 'Configurações > Unidades');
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
            const caixa = document.querySelector('.caixa-ferramentas'), c = caixa.getBoundingClientRect(), base = document.getElementById('pesquisa').getBoundingClientRect(), menu = document.querySelector('.painel-alternar').getBoundingClientRect();
            return { caixa: mapa.right === innerWidth && c.right < innerWidth && Math.abs(c.top - base.top) < 1 && base.right < c.left && base.left > menu.right && Math.abs(base.top - menu.top) < 1 && Math.abs(base.height - menu.height) < 1 && c.bottom < mapa.bottom && barra.right < c.left
                    && caixa.scrollHeight <= caixa.clientHeight && !document.getElementById('caixa-alternar'), lateral: getComputedStyle(lateral).visibility,
                abas: getComputedStyle(document.querySelector('.painel-abas')).display,
                barraEmbaixo: barra.bottom > mapa.bottom - 40, barraNoMeio: Math.abs((barra.left + barra.right) / 2 - (mapa.left + c.left) / 2) < 4 };
        });
        afirmar.ok(s.caixa, 'tela pequena: caixa flutuando à direita, sem rolar e sem botão de ocultar; a pesquisa entre o ☰ e a caixa, na altura do ☰; zoom sem encostar na caixa; o mapa até a borda');
        afirmar.igual(s.lateral, 'hidden', 'barra lateral oculta em tela pequena');
        afirmar.igual(s.abas, 'none', 'abas da barra ocultas com ela fechada');
        afirmar.ok(s.barraEmbaixo && s.barraNoMeio, 'barra flutuante no meio da base do mapa, à esquerda da caixa');
        if (!(await pg.isVisible('#ferr-nova'))) await pg.click('#ferr-adicionar');   // Adicionar camada > Nova camada
        await pg.click('#ferr-nova');
        await pg.waitForSelector('#camada-nova-dialog[open]');
        await pg.fill('#camada-nova-nome', 'Abas');
        await pg.click('#camada-nova-ok');
        await pg.mouse.move(150, 400);
        const cor = await pg.evaluate(() => {
            // :hover dos botões de alternância só dentro de @media (hover: hover): no toque ele fica preso depois do toque
            const soltos = [];
            const ver = (regras, dentroHover) => [...regras].forEach(r => {
                if (r.selectorText) { if (/\.(botao-flutuante|painel-alternar|painel-aba|pesquisa-modo|pesquisa-botao|pesquisa-menu-item|rota-perfil|rota-botao)[^,]*:hover/.test(r.selectorText) && !dentroHover) soltos.push(r.selectorText); }
                else if (r.cssRules) ver(r.cssRules, dentroHover || /hover:\s*hover/.test(r.conditionText || ''));
            });
            [...document.styleSheets].forEach(f => { try { ver(f.cssRules, false); } catch { /* outra origem */ } });
            return { soltos };
        });
        afirmar.igual(cor.soltos, [], ':hover dos botões de alternância só com mouse');
        afirmar.ok(await pg.evaluate(() => {
            const fundo = (q) => getComputedStyle(document.querySelector(q)).backgroundColor;
            return ['.painel-alternar'].every(q => document.querySelector(q).classList.contains('botao-flutuante') && fundo(q) === fundo('.mapa-flutuante'));
        }), 'o ☰, solto sobre o mapa, com a área de proteção: o fundo da barra de zoom (.botao-flutuante)');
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
        const chave = () => p3.evaluate(() => ({ ligado: document.getElementById('gps-switch').checked, dica: (x => x.title || x.dataset.dica || '')(document.querySelector('.gps-chave')),
            ponto: !!document.querySelector('.leaflet-gps-pane .marca-gps'), trilha: document.getElementById('ferr-trilha').getAttribute('aria-pressed') }));
        // Minha posição liga o GPS, e o switch liga junto; a precisão fica na dica do switch
        await p3.click('#mapa-posicao');
        await p3.waitForSelector('.leaflet-gps-pane .marca-gps .icone-location-crosshairs');
        let g = await chave();
        afirmar.ok(g.ligado && /^GPS ligado: precisão ±5,0 m\n/.test(g.dica) && /UTM 25S/.test(g.dica), 'Minha posição liga o switch; dica com a precisão: ' + JSON.stringify(g));
        // o switch desliga e liga
        await p3.click('label[for="gps-switch"]');
        g = await chave();
        afirmar.ok(!g.ligado && !g.ponto && g.dica.startsWith('GPS desligado'), 'switch desliga o GPS (some o ponto): ' + JSON.stringify(g));
        await p3.click('label[for="gps-switch"]');
        await p3.waitForSelector('.leaflet-gps-pane .marca-gps');
        afirmar.ok((await chave()).ligado, 'switch liga o GPS');
        // com a trilha gravando, desligar pergunta antes: Continuar gravando mantém; Desligar o GPS para a trilha
        if (!(await p3.isVisible('#ferr-trilha'))) await p3.click('#ferr-ferramentas');
        await p3.click('#ferr-trilha');
        await p3.click('label[for="gps-switch"]');
        await p3.waitForSelector('.pergunta-dialog[open]');
        afirmar.ok((await chave()).ligado, 'enquanto pergunta, o switch fica ligado');
        await p3.click('.pergunta-dialog[open] .br-button.primary');
        g = await chave();
        afirmar.ok(g.ligado && g.trilha === 'true' && /Trilha: gravando/.test(g.dica), 'Continuar gravando: GPS e trilha seguem: ' + JSON.stringify(g));
        await p3.click('label[for="gps-switch"]');
        await p3.waitForSelector('.pergunta-dialog[open]');
        await p3.click('.pergunta-dialog[open] .br-button.secondary');
        await p3.waitForFunction(() => !document.getElementById('gps-switch').checked);
        g = await chave();
        afirmar.ok(!g.ligado && g.trilha === 'false', 'Desligar o GPS para a trilha: ' + JSON.stringify(g));
        // Gravar trilha também liga o GPS (o switch acompanha)
        await p3.click('#ferr-trilha');
        afirmar.ok((await chave()).ligado, 'Gravar trilha liga o switch');
        await p3.close();

        // permissão negada: o switch volta a desligado e aparece um aviso
        const p4 = await ctx.browser.newPage({ viewport: { width: 1000, height: 700 } });
        await p4.goto(ctx.url + '/app.html');
        await p4.waitForSelector('.leaflet-container');
        await p4.context().clearPermissions();
        await p4.click('label[for="gps-switch"]');
        await p4.waitForFunction(() => !document.getElementById('gps-switch').checked && /permissão/.test(document.body.textContent));
        await p4.close();

        // rodapé: Exportar à esquerda e o switch à direita, sem se sobrepor, no computador e no celular
        for (const [width, height] of [[1440, 900], [375, 740]]) {
            const p5 = await ctx.browser.newPage({ viewport: { width, height } });
            await p5.goto(ctx.url + '/app.html');
            await p5.waitForSelector('.leaflet-container');
            const f = await p5.evaluate(() => {
                const e = document.getElementById('exportar-btn').getBoundingClientRect(), s = document.querySelector('.gps-chave').getBoundingClientRect(),
                    r = document.querySelector('.app-footer').getBoundingClientRect();
                return { sobrepoe: s.left < e.right, dentro: s.right <= r.right && s.bottom <= r.bottom && s.top >= r.top, direita: r.right - s.right, mesmaLinha: Math.abs((s.top + s.bottom) - (e.top + e.bottom)) < 4 };
            });
            afirmar.ok(!f.sobrepoe && f.dentro && f.direita < 40 && f.mesmaLinha, `rodapé em ${width}×${height}: switch à direita, sem cobrir Exportar: ` + JSON.stringify(f));
            await p5.close();
        }
    }
};

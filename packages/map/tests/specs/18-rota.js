/* Barra de pesquisa com seletor de modo e rota sem internet: regras (nucleo/rota-regras.js) e, no Chromium, Configurações > Rotas
 * (rede de Mônaco, tests/fixtures/monaco.efrb: dados © colaboradores do OpenStreetMap, ODbL; compilada pelo
 * roadgraph-router 0.3.0, MIT, test-fixtures/historical do repositório dele; endereços cadastrados, um deles na posição do
 * GPS), o seletor 🔍▾ (menu, Buscar inativo sem camada), Traçar rota com Origem no GPS e Destino num endereço, perfil,
 * inverter, fechar; coordenadas digitadas na Origem e no Destino; origem e destino marcados no mapa; Criar camada; texto da busca levado ao Destino; depois, sem internet,
 * recarregar e calcular de novo com a rede guardada; remover a rede. */
const path = require('path');
const { afirmar, esperarAte, modulo, RAIZ, mapaPronto } = require('../lib');

const A = { lat: 43.7384, lng: 7.4246 }, B = { lat: 43.7325, lng: 7.4189 };   // o exemplo do roadgraph-router: 1210 m de carro

async function regras() {
    const r = await modulo('js/nucleo/rota-regras.js');
    afirmar.igual([r.textoDistancia(850.4), r.textoDistancia(12430), r.textoDistancia(152000)], ['850 m', '12,4 km', '152 km'], 'distância');
    afirmar.igual([r.textoDuracao(20), r.textoDuracao(1110), r.textoDuracao(3900)], ['1 min', '19 min', '1 h 05 min'], 'tempo');
    afirmar.igual(r.perfisDasRedes([{ id: 'v', perfis: ['car', 'truck'] }, { id: 'p', perfis: ['bicycle', 'pedestrian', 'car'] }]).map(o => `${o.nome}:${o.rede}`),
        ['A pé:p', 'Bicicleta:p', 'Carro:v', 'Caminhão:v'], 'perfis das redes, a pé primeiro, o carro da primeira rede');
    // várias redes: a rota usa as que têm o perfil e cobrem origem e destino, na ordem de carga
    const caixa = (minLat, minLng, maxLat, maxLng) => ({ minLat, minLng, maxLat, maxLng });
    const norte = { id: 'n', perfis: ['car'], cobertura: caixa(10, 0, 20, 10) }, sul = { id: 's', perfis: ['car', 'pedestrian'], cobertura: caixa(0, 0, 10, 10) };
    const grande = { id: 'g', perfis: ['car'], cobertura: caixa(0, 0, 20, 10) }, quebrada = { id: 'q', perfis: ['car'], cobertura: caixa(0, 0, 20, 10), erro: 'x' };
    const pN = { lat: 15, lng: 5 }, pN2 = { lat: 12, lng: 3 }, pS = { lat: 5, lng: 5 }, fora = { lat: 50, lng: 50 };
    const ids = (l) => l.map(x => x.id).join(',');
    afirmar.igual(ids(r.redesDaRota([norte], 'car', pN, pN2)), 'n', 'uma rede que cobre os dois pontos');
    afirmar.igual(ids(r.redesDaRota([sul, norte], 'car', pN, pN2)), 'n', 'duas redes: a que cobre os pontos, não a primeira');
    afirmar.igual(ids(r.redesDaRota([quebrada, norte, grande], 'car', pN, pN2)), 'n,g', 'redes sobrepostas, na ordem; a que não abriu fica fora');
    afirmar.igual(ids(r.redesDaRota([norte, sul], 'car', pN, pS)), '', 'origem e destino em redes diferentes');
    afirmar.ok(/redes de ruas diferentes/.test(r.mensagemSemRede([norte, sul], 'car', pN, pS)), 'aviso de redes diferentes');
    afirmar.igual(ids(r.redesDaRota([norte, sul], 'pedestrian', pN, pN2)), '', 'perfil só em rede que não cobre');
    afirmar.ok(/fora da área/.test(r.mensagemSemRede([norte, sul], 'pedestrian', pN, pN2)) && /fora da área/.test(r.mensagemSemRede([norte], 'car', pN, fora)), 'aviso de fora da área');
    afirmar.ok(/perfil bicicleta/.test(r.mensagemSemRede([norte, sul], 'bicycle', pN, pN2)) && /Nenhuma rede/.test(r.mensagemSemRede([], null, pN, pN2)), 'aviso de perfil ausente');
    const c = r.coberturaDe([{ bounds: { minLat: 1, minLng: 2, maxLat: 3, maxLng: 4 } }, { bounds: { minLat: 0, minLng: 3, maxLat: 2, maxLng: 6 } }]);
    afirmar.igual(c, { minLat: 0, minLng: 2, maxLat: 3, maxLng: 6 }, 'cobertura de dois pedaços');
    afirmar.ok(r.dentro(c, { lat: 1, lng: 5 }) && !r.dentro(c, { lat: 4, lng: 5 }) && !r.dentro(null, { lat: 1, lng: 5 }), 'dentro e fora da cobertura');
    afirmar.ok(/longe de qualquer via/.test(r.mensagemErro('ORIGIN_NOT_ON_GRAPH')) && /\(xyz\)/.test(r.mensagemErro('', 'xyz')), 'mensagens de erro');
    const f = r.feicaoDaRota({ distanceMeters: 1210.2, durationSeconds: 111, geometry: { type: 'LineString', coordinates: [[7.4, 43.7], [7.41, 43.71]] } }, 'car');
    afirmar.igual([f.geometry.type, f.properties.nome, f.properties.distancia_m, f.properties.tempo_min], ['LineString', 'Rota (carro)', 1210, 2], 'feição da rota');
    afirmar.igual(['-7.115, -34.861', '-7,115000, -34,861000', '-7,115; -34,861', '95, 10', 'Casa'].map(t => r.lerCoordenada(t)),
        [{ lat: -7.115, lng: -34.861 }, { lat: -7.115, lng: -34.861 }, { lat: -7.115, lng: -34.861 }, null, null], 'coordenada digitada');
    const lista = [r.novoEndereco('Casa', '-7,1, -34,8', [])];
    let erro = '';
    try { r.novoEndereco('casa', '-7, -34', lista); } catch (e) { erro = e.message; }
    afirmar.ok(/Já há/.test(erro) && r.sanearEnderecos([...lista, { nome: 'X', lat: 99, lng: 0 }, { nome: '', lat: 1, lng: 1 }]).length === 1, 'endereços: nome único, coordenada válida');
    afirmar.igual(r.sugestoesDeRota('origem', '', lista).map(s => s.tipo), ['local', 'endereco', 'mapa'], 'Origem: GPS, endereços e mapa');
    afirmar.igual(r.sugestoesDeRota('destino', '', lista).map(s => s.tipo), ['endereco', 'mapa'], 'Destino: endereços e mapa, sem o GPS');
    afirmar.igual(r.sugestoesDeRota('destino', 'sede', lista).map(s => s.tipo), ['mapa'], 'o texto filtra os endereços');
}

module.exports = {
    nome: 'Barra de pesquisa com seletor e rota sem internet: Configurações > Rotas, GPS, endereços, mapa, camada e cálculo offline',
    async run(ctx) {
        await regras();

        const contexto = await ctx.browser.newContext({ viewport: { width: 1800, height: 1000 }, geolocation: { latitude: A.lat, longitude: A.lng, accuracy: 5 }, permissions: ['geolocation'] });
        const page = await contexto.newPage();
        const erros = [];
        page.on('pageerror', e => erros.push(e.message));
        page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_NAME|ERR_INTERNET|Failed to load resource/.test(m.text())) erros.push(m.text()); });
        const abrir = async () => {
            await page.goto(ctx.url + '/app.html');
            await mapaPronto(page);
            await page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0);
        };
        await abrir();
        const resumo = () => page.textContent('#rota-resumo');
        const esperarResumo = async (antes) => {
            await page.waitForFunction((a) => { const r = document.getElementById('rota-resultado'), t = document.getElementById('rota-resumo').textContent; return !r.hidden && t && t !== a; }, antes, { timeout: 15000 });
            return resumo();
        };
        const sugestoes = () => page.$$eval('#pesquisa-resultados:not([hidden]) .pesquisa-item-nome', els => els.map(e => e.textContent));
        const estado = () => page.evaluate(() => ({ modo: document.getElementById('pesquisa').dataset.modo, origem: document.getElementById('rota-origem').value,
            destino: document.getElementById('rota-destino').value, foco: document.activeElement.id, ir: document.getElementById('rota-ir').disabled }));

        // Configurações > Rotas: rede e endereços (um na posição do GPS)
        await page.click('#settings-btn');
        await page.click('#settings-tab-rotas');
        await page.setInputFiles('#rotas-carregar', path.join(RAIZ, 'tests/fixtures/monaco.efrb'));
        await page.waitForFunction(() => /monaco\.efrb · 25 kB · Carro, Caminhão/.test(document.getElementById('rotas-redes-list').textContent), null, { timeout: 15000 });
        await page.click('#rotas-endereco-gps');
        afirmar.ok(/Ligue o GPS/.test(await page.textContent('#rotas-enderecos-msg')), 'sem GPS: pede para ligar');
        await page.evaluate(() => document.getElementById('gps-switch').click());
        await esperarAte(page, async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); return !!state.gps; }, { timeout: 10000 });
        await page.click('#rotas-endereco-gps');
        afirmar.ok((await page.inputValue('#rotas-endereco-coord')).startsWith('43,738400'), 'Usar minha posição preenche a coordenada');
        await page.fill('#rotas-endereco-nome', 'Casa');
        await page.click('#rotas-endereco-add');
        await page.fill('#rotas-endereco-nome', 'Praça');
        await page.fill('#rotas-endereco-coord', `${B.lat}, ${B.lng}`);
        await page.click('#rotas-endereco-add');
        await page.fill('#rotas-endereco-nome', 'casa');
        await page.fill('#rotas-endereco-coord', '1, 1');
        await page.click('#rotas-endereco-add');
        afirmar.ok(/Já há/.test(await page.textContent('#rotas-enderecos-msg')), 'nome repetido recusado');
        afirmar.ok(/Endereços \(2\)/.test(await page.textContent('#rotas-enderecos-count')), 'dois endereços cadastrados');
        await page.click('#settings-close');
        await page.evaluate(() => document.getElementById('gps-switch').click());   // desliga: o GPS volta a ligar ao calcular

        // seletor: menu com Buscar (inativo, sem camada) e Traçar rota
        afirmar.ok(await page.isHidden('#pesquisa-menu') && !(await page.isVisible('#ferr-rota').catch(() => false)), 'menu fechado e sem botão Rota na caixa');
        await page.click('#pesquisa-modo');
        afirmar.ok(await page.isVisible('#pesquisa-menu') && await page.isDisabled('#pesquisa-menu-busca') && await page.getAttribute('#pesquisa-modo', 'aria-expanded') === 'true', 'menu aberto, Buscar inativo sem camada');
        await page.click('#pesquisa-menu-rota');
        let e = await estado();
        afirmar.ok(e.modo === 'rota' && e.origem === 'Meu local' && e.destino === '' && e.foco === 'rota-destino' && e.ir, 'Traçar rota: Origem em Meu local, foco no Destino, ↵ inativo: ' + JSON.stringify(e));
        afirmar.igual(await sugestoes(), ['Casa', 'Praça', 'Marcar no mapa'], 'Destino: endereços e Marcar no mapa');
        afirmar.ok(await page.isVisible('.rota-perfil[data-perfil="car"]'), 'perfis da rede');
        await page.keyboard.type('pra');
        afirmar.igual(await sugestoes(), ['Praça', 'Marcar no mapa'], 'digitar filtra os endereços');
        afirmar.ok(!(await estado()).ir, '↵ ativo com texto no Destino');
        await page.keyboard.press('Enter');
        const carro = await esperarResumo('');
        afirmar.ok(/^1,2 km · \d+ min \(carro\)$/.test(carro) && (await estado()).destino === 'Praça', 'do GPS até a Praça, de carro: ' + carro);
        afirmar.ok(await page.evaluate(() => __formas('rota').length > 0) && (await page.$$('.rota-marca')).length === 2, 'rota e marcas A e B no mapa');

        await page.click('.rota-perfil[data-perfil="truck"]');
        const caminhao = await esperarResumo(carro);
        afirmar.ok(/\(caminhão\)$/.test(caminhao), 'recalcula com o caminhão: ' + caminhao);
        await page.click('#rota-inverter');
        await page.waitForFunction(() => document.getElementById('rota-origem').value === 'Praça' && document.getElementById('rota-destino').value === 'Meu local');
        await page.waitForSelector('#rota-resultado:not([hidden])');
        await page.click('#pesquisa-limpar');
        e = await estado();
        afirmar.ok(e.modo === 'inicio' && await page.isVisible('#pesquisa-nome') && await page.evaluate(() => __formas('rota').length === 0), '× fecha a rota e volta ao início');

        // coordenadas digitadas: decimal na Origem, graus, minutos e segundos no Destino (Enter usa a identificada)
        await page.click('#pesquisa-modo');
        await page.click('#pesquisa-menu-rota');
        await page.fill('#rota-origem', `${A.lat} N, ${A.lng} E`);
        afirmar.igual((await sugestoes())[0], '43,738400°, 7,424600°', 'coordenada identificada na lista da Origem');
        await page.focus('#rota-origem');
        await page.keyboard.press('Enter');
        afirmar.igual((await estado()).origem, '43,738400°, 7,424600°', 'Enter usa a coordenada na Origem');
        await page.fill('#rota-destino', '43°43\'57"N 7°25\'08,04"E');
        await page.focus('#rota-destino');
        await page.keyboard.press('Enter');
        const digitada = await esperarResumo('');   // o resultado some ao digitar: o que aparece é o novo
        afirmar.ok(/^1,\d km · /.test(digitada) && (await estado()).destino === '43,732500°, 7,418900°', 'rota entre as coordenadas digitadas: ' + digitada);
        await page.click('#pesquisa-limpar');

        // origem e destino marcados no mapa (uma camada com a linha A–B dá a posição deles na tela)
        await page.evaluate(async ([a, b]) => {
            const { bus } = await import('./js/nucleo/aplicativo-estado.js');
            bus.emit('criar-camada', { nome: 'Teste', tipo: 'linha', feicao: { type: 'Feature', geometry: { type: 'LineString', coordinates: [[a.lng, a.lat], [b.lng, b.lat]] }, properties: { nome: 'AB' } } });
        }, [A, B]);
        const posicoes = async () => {
            await page.evaluate(async () => { const { bus } = await import('./js/nucleo/aplicativo-estado.js'); bus.emit('ajustar'); });
            await page.waitForTimeout(600);
            return page.evaluate(async () => {
                const { state } = await import('./js/nucleo/aplicativo-estado.js');
                const cor = state.camadas.find(c => c.nome === 'Teste').cor.toLowerCase();
                const r = [...__formas()].find(p => (p.getAttribute('stroke') || '').toLowerCase() === cor).getBoundingClientRect();
                const a = { x: r.right, y: r.top }, b = { x: r.left, y: r.bottom };
                const livre = (p) => document.elementFromPoint(p.x, p.y)?.closest('#mapa') && !document.elementFromPoint(p.x, p.y).closest('.pesquisa, .caixa-ferramentas');
                return { a, b, livres: livre(a) && livre(b) };
            });
        };
        const marcarNoMapa = async (campo, ponto) => {
            await page.click(campo);
            await page.click('#pesquisa-resultados .pesquisa-item:has-text("Marcar no mapa")');
            await page.mouse.click(ponto.x, ponto.y);
            await page.waitForTimeout(150);
        };
        let pontos = await posicoes();
        afirmar.ok(pontos.livres, 'A e B à vista, fora da barra');
        await page.click('#pesquisa-modo');
        await page.click('#pesquisa-menu-rota');
        await marcarNoMapa('#rota-origem', pontos.a);
        await marcarNoMapa('#rota-destino', pontos.b);
        const tocado = await esperarResumo('');
        afirmar.ok(/km · \d+ min \(caminhão\)$/.test(tocado) && /^Ponto no mapa: 43,73/.test((await estado()).origem), 'origem e destino capturados no mapa (o perfil escolhido continua): ' + tocado);
        await page.click('#rota-camada');
        const camada = await page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const c = state.camadas.find(x => x.nome === 'Rotas');
            return c && { tipo: c.tipo, n: c.feicoes.length, campos: c.campos.map(k => k.nome), dist: c.feicoes[0].properties.distancia_m };
        });
        afirmar.ok(camada && camada.tipo === 'linha' && camada.n === 1 && camada.campos.join() === 'distancia_m,tempo_min' && camada.dist > 900 && camada.dist < 1600, 'camada Rotas: ' + JSON.stringify(camada));
        // com a camada criada: "Adicionar a Rotas" e o menu com as camadas de rota e Nova camada; escolher só muda o destino
        const rotas = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas.filter(c => c.recebe === 'Rotas').map(c => `${c.nome}:${c.feicoes.length}`).sort());
        const itens = () => page.$$eval('#rota-camada-menu:not([hidden]) .pesquisa-menu-item', els => els.map(b => b.textContent + (b.getAttribute('aria-checked') === 'true' ? ' *' : '')));
        const botao = () => page.textContent('#rota-camada');
        // depois de gravar, só o botão some; traçar de novo o traz de volta
        const deNovo = async () => { await page.click('#rota-ir'); await page.waitForSelector('#rota-camada:visible', { timeout: 15000 }); };
        const fechado = async () => await page.isHidden('#rota-camada') && await page.isVisible('#rota-resumo') && await page.evaluate(() => __formas('rota').length > 0);
        afirmar.ok(await fechado(), 'gravada: o botão some; a rota, a distância e o tempo ficam');
        await deNovo();
        afirmar.igual(await botao(), 'Adicionar a Rotas', 'o botão diz a camada');
        await page.click('#rota-camada-abrir');
        afirmar.igual(await itens(), ['Rotas *', 'Nova camada'], 'menu: só a camada criada pelo aplicativo (a "Teste", de linhas, fica fora)');
        const folga = await page.evaluate(() => { const g = document.getElementById('rota-camada').parentElement.getBoundingClientRect(), m = document.getElementById('rota-camada-menu').getBoundingClientRect(); return [m.top - g.bottom, m.left - g.left, m.right - g.right].map(v => Math.abs(v)); });
        afirmar.ok(folga.every(v => v < 1), 'lista encostada no botão, com a largura dele: ' + folga);
        await page.keyboard.press('Escape');
        afirmar.ok(await page.isHidden('#rota-camada-menu') && await page.isVisible('#rota-resultado'), 'Esc fecha só o menu');
        await page.click('#rota-camada-abrir');
        await page.click('#rota-camada-menu .pesquisa-menu-item:has-text("Nova camada")');
        afirmar.igual([await rotas(), await botao()], [['Rotas:1'], 'Criar camada'], 'Nova camada só muda o destino: nada é gravado');
        await page.click('#rota-camada');
        afirmar.igual([await rotas(), await botao()], [['Rotas (2):1', 'Rotas:1'], 'Adicionar a Rotas (2)'], 'o botão cria a camada já com a rota, e ela vira a do botão');
        await deNovo();
        await page.click('#rota-camada-abrir');
        afirmar.igual(await itens(), ['Rotas (2) *', 'Rotas', 'Nova camada'], 'menu com as duas');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        afirmar.igual([await rotas(), await botao()], [['Rotas (2):1', 'Rotas:1'], 'Adicionar a Rotas'], 'escolher outra só muda o destino');
        await page.click('#rota-camada');
        afirmar.igual(await rotas(), ['Rotas (2):1', 'Rotas:2'], 'o botão grava na escolhida');
        afirmar.ok(await fechado(), 'o botão some de novo');
        await page.click('#pesquisa-limpar');

        // busca na camada → rota: o texto vai para o Destino
        await page.evaluate(async () => { const { bus, state } = await import('./js/nucleo/aplicativo-estado.js'); bus.emit('selecionar-camada', state.camadas.find(c => c.nome === 'Teste').id); });
        await page.click('#pesquisa-nome');
        afirmar.ok(await page.evaluate(() => document.activeElement.id === 'pesquisa-campo') && await page.isDisabled('#pesquisa-ir'), 'o nome vira o campo, ↵ inativo vazio');
        await page.keyboard.type('Praç');
        afirmar.ok(!(await page.isDisabled('#pesquisa-ir')), '↵ ativo com texto');
        await page.click('#pesquisa-modo');
        await page.click('#pesquisa-menu-rota');
        e = await estado();
        afirmar.ok(e.modo === 'rota' && e.origem === 'Meu local' && e.destino === 'Praç', 'o texto da busca vira o Destino: ' + JSON.stringify(e));
        afirmar.igual(await sugestoes(), ['Praça', 'Marcar no mapa'], 'e já filtra os endereços');
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        afirmar.igual((await estado()).modo, 'inicio', 'Esc fecha a lista e depois a rota');

        // sem internet: recarrega (o service worker serve o app e o motor; a rede vem do IndexedDB) e calcula de novo
        await page.reload();
        await mapaPronto(page);
        await page.evaluate(() => navigator.serviceWorker.ready);   // a instalação baixa o app inteiro (ADR-0010): sem rede só depois dela
        await page.waitForTimeout(1500);
        await contexto.setOffline(true);
        await abrir();
        await page.click('#pesquisa-modo');
        await page.click('#pesquisa-menu-rota');
        await page.waitForSelector('.rota-perfil[data-perfil="car"]', { timeout: 15000 });
        await page.keyboard.type('praça');
        await page.click('#rota-ir');
        const offline = await esperarResumo('');
        afirmar.ok(/^1,2 km · \d+ min \(carro\)$/.test(offline), 'sem internet, com a rede guardada: ' + offline);
        await contexto.setOffline(false);

        // a nota leva à página dos arquivos de rotas; o botão de enquadrar fecha a janela e mostra a área da rede no mapa
        await page.click('#settings-btn');
        await page.click('#settings-tab-rotas');
        afirmar.ok(await page.$('#settings-panel-rotas a[href$="#rotas-offline"][target="_blank"]'), 'nota com o link dos arquivos de rotas off-line');
        await page.click('#rotas-redes-list .queue-item-enquadrar');
        await page.waitForFunction(() => __formas('area-rede').length > 0, null, { timeout: 5000 });
        afirmar.ok(!(await page.evaluate(() => document.getElementById('settings-dialog').open)), 'enquadrar fecha a janela de Configurações');

        // remover a rede: a barra avisa e leva a Configurações
        await page.click('#settings-btn');
        await page.click('#settings-tab-rotas');
        await page.click('#rotas-redes-list [aria-label^="Remover"], #rotas-redes-list [title^="Remover"]');
        await page.waitForFunction(() => /Nenhuma rede/.test(document.getElementById('rotas-redes-list').textContent));
        await page.click('#settings-close');
        await page.click('#rota-ir');
        await page.waitForFunction(() => /Nenhuma rede de ruas/.test(document.getElementById('rota-status').textContent));
        await page.click('#rota-status .rota-botao');
        afirmar.ok(await page.isVisible('#settings-panel-rotas'), 'o aviso abre Configurações > Rotas');
        afirmar.semErros(erros);
        await contexto.close();
    }
};

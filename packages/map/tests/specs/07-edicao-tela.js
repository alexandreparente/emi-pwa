/* Edição na tela (Chromium): cria a camada "Lotes" (Adicionar camada), desenha um quadrado, divide com o mouse (aviso com a área das partes),
 * une de volta, desfaz e refaz; menu de contexto (botão direito) com Propriedades (área; só leitura); sair da edição
 * pergunta se deve salvar; camada KML: propriedades só de leitura, centroides da camada em "fazenda (centroide)"; excluir
 * feição e descartar; propriedades da camada (nome, cor, traço); trilha na lista; guarda e lê de novo ao recarregar; tabela de atributos (escolher, editar, criar coluna, salvar, excluir, criar
 * linha); exporta a camada selecionada em GeoJSON pelo menu do rodapé, com a coluna nova. */
const fs = require('fs'), os = require('os'), path = require('path');
const { afirmar, ligarSelecionar, aba, escolher, mapaPronto, tocarFerramenta, salvarEdicao } = require('../lib');
const { abrirMapa } = require('./01-carga');

const KML = `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>Fazenda A</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-34.905,-7.105 -34.895,-7.105 -34.895,-7.095 -34.905,-7.095 -34.905,-7.105</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>`;

module.exports = {
    nome: 'Edição na tela: camada criada, dividir, unir, desfazer, menu de contexto, Salvar ao sair; camada KML; guardar e exportar',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const estado = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return { n: state.rascunho.length, ferramenta: state.ferramenta, editando: state.editando && state.camadas.find(c => c.id === state.editando).nome,
                camadas: state.camadas.map(c => `${c.nome}:${c.tipo}:${c.feicoes.length}`) };
        });
        const toast = () => page.evaluate(() => document.getElementById('toast').innerText);
        const menu = async (x, y) => {
            await page.mouse.click(x, y, { button: 'right' });
            await page.waitForSelector('.menu-contexto:not([hidden])');
            return page.evaluate(() => [...document.querySelectorAll('.menu-contexto .br-item')].map(b => b.textContent.trim()));
        };
        const itemMenu = (texto) => page.click(`.menu-contexto .br-item:has-text("${texto}")`);

        await tocarFerramenta(page, 'nova');
        await page.fill('#camada-nova-nome', 'Lotes');
        await page.click('#camada-nova-ok');
        await page.waitForSelector('.camada-em-edicao', { state: 'attached' });   // a lista pode estar em outra aba
        afirmar.igual((await estado()).editando, 'Lotes', 'camada criada e em edição');
        await page.evaluate(async () => {
            const { bus } = await import('./js/nucleo/aplicativo-estado.js');
            const q = [[-34.90, -7.10], [-34.89, -7.10], [-34.89, -7.09], [-34.90, -7.09], [-34.90, -7.10]];
            bus.emit('criar-feicao', { type: 'Feature', geometry: { type: 'Polygon', coordinates: [q] }, properties: {} });
            bus.emit('criar-feicao', { type: 'Feature', geometry: { type: 'Point', coordinates: [-34.895, -7.095] }, properties: {} });
            bus.emit('ajustar');
        });
        await page.waitForTimeout(500);
        afirmar.igual((await estado()).n, 1, 'a camada de polígonos recusa o ponto');
        afirmar.ok(await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.pendente), 'mudança não salva: pendente');
        afirmar.ok(!(await page.$('#selecao')), 'sem o painel da seleção');

        const m = await page.evaluate(() => { const r = document.getElementById('mapa').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
        const cx = m.x + m.w / 2, cy = m.y + m.h / 2;
        await ligarSelecionar(page);
        afirmar.ok(await page.isDisabled('#ferr-dividir') && await page.isDisabled('#ferr-unir'), 'Dividir e Unir inativos sem polígono selecionado');
        await page.mouse.click(cx, cy); await page.waitForTimeout(300);
        afirmar.ok(!(await page.isDisabled('#ferr-dividir')) && !(await page.isDisabled('#ferr-unir')), 'Dividir e Unir ativos com o polígono selecionado');
        await page.click('#ferr-dividir');
        await page.mouse.click(cx, m.y + 20); await page.waitForTimeout(200);
        await page.mouse.move(cx + 3, m.y + m.h / 2); await page.waitForTimeout(200);
        afirmar.ok(await page.evaluate(() => [...__formas()].some(p => p.getAttribute('stroke') === '#e52207' && p.getAttribute('stroke-dasharray') === '8 6')), 'linha de corte tracejada');
        await page.mouse.click(cx + 5, m.y + m.h - 20); await page.waitForTimeout(200);
        await page.mouse.click(cx + 5, m.y + m.h - 20); await page.waitForTimeout(500);
        afirmar.ok((await estado()).n === 2 && (await estado()).ferramenta === 'selecionar', 'dividido em 2, volta a Selecionar');
        afirmar.ok(/Dividido em 2 pedaços: [\d,]+ ha; [\d,]+ ha/.test(await toast()), 'aviso com a área das partes: ' + await toast());
        afirmar.ok(!(await page.evaluate(() => [...document.querySelectorAll('.painel-mapa')].some(p => !p.hidden))), 'nenhum painel aberto depois de editar');

        await page.mouse.click(cx - 100, cy); await page.waitForTimeout(300);
        await page.click('#ferr-unir');
        await page.waitForTimeout(300);
        const cores = await page.evaluate(() => [...__formas()].map(p => p.getAttribute('stroke')).filter(c => ['#9e9e9e', '#f5f52d'].includes(c)).sort());
        afirmar.igual(cores, ['#9e9e9e', '#f5f52d'], 'em Unir, o polígono escolhido em destaque e o outro acinzentado');
        await page.mouse.click(cx + 100, cy); await page.waitForTimeout(500);
        afirmar.ok(!(await page.evaluate(() => [...__formas()].some(p => p.getAttribute('stroke') === '#9e9e9e'))), 'depois de unir, nada acinzentado');
        afirmar.igual((await estado()).n, 1, 'unido');
        afirmar.ok(/mesclados: 122,1[78] ha/.test(await toast()), 'a união tem a área original');
        await page.click('#ferr-desfazer'); await page.waitForTimeout(200);
        afirmar.igual((await estado()).n, 2, 'desfazer a união');
        await page.click('#ferr-desfazer'); await page.waitForTimeout(200);
        afirmar.igual((await estado()).n, 1, 'desfazer a divisão');
        await page.click('#ferr-refazer'); await page.waitForTimeout(200);
        afirmar.igual((await estado()).n, 2, 'refazer a divisão');

        // menu de contexto na camada em edição e Propriedades com o nome editável
        const itens = await menu(cx - 100, cy);
        afirmar.igual(itens, ['Propriedades', 'Copiar coordenada daqui', 'Copiar feição', 'Criar centroide', 'Criar buffer', 'Criar camada da seleção', 'Excluir feição'], 'menu da feição em edição');
        await itemMenu('Propriedades');
        await page.waitForSelector('.propriedades-dialog[open]');
        const props = await page.evaluate(() => document.querySelector('.propriedades-dialog').innerText);
        afirmar.ok(/Camada\s+Lotes/.test(props) && /Área\s+\d/.test(props) && /Perímetro/.test(props) && /Centroide/.test(props) && !/Propriet/.test(props), 'propriedades: ' + props.replace(/\s+/g, ' '));
        afirmar.ok(!(await page.$('.propriedades-dialog input, .propriedades-dialog textarea')), 'propriedades sem os campos nome e observação');
        await page.click('.propriedades-dialog .br-button.primary');
        // o nome, pelo mesmo evento da tabela de atributos
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); bus.emit('atributos', state.rascunho[0].id, { nome: 'Lote 1' }); });

        // rótulos: nome e medidas da camada em edição; padrão do polígono: só a área; Configurações > Rótulos acrescenta
        // perímetro, lados e nº dos vértices
        // Rótulos (grupo): abre, toca nos botões e fecha (na edição, as ferramentas de edição voltam)
        const tocarRotulos = async (...ids) => { for (const id of ids) await tocarFerramenta(page, id); };
        const rotulos = () => page.evaluate(() => ({ area: [...document.querySelectorAll('.rotulo-area')].map(e => e.innerText.replace(/\s+/g, ' ')),
            lados: document.querySelectorAll('.rotulo-segmento').length, vertices: [...document.querySelectorAll('.rotulo-vertice')].map(e => e.innerText) }));
        await tocarRotulos('rotulos', 'medidas');
        await page.waitForTimeout(300);
        let rot = await rotulos();
        afirmar.ok(rot.area.some(t => /^Lote 1 \d+,\d+ ha$/.test(t)) && rot.lados === 0 && rot.vertices.length === 0, 'rótulos padrão (nome e área): ' + JSON.stringify(rot));
        const marcarRotulos = async (ids) => {
            await page.click('#settings-btn');
            await page.waitForSelector('#settings-dialog[open]');
            await page.click('#settings-tab-rotulos');
            for (const id of ids) await page.click(`label[for="${id}"]`);
            await page.click('#settings-close');
            await page.waitForTimeout(300);
        };
        const OPCOES = ['rot-poligono-perimetro', 'rot-poligono-segmento', 'rot-poligono-vertice'];
        await marcarRotulos(OPCOES);
        rot = await rotulos();
        afirmar.ok(rot.area.some(t => /Lote 1 \d+,\d+ ha Perímetro \d/.test(t)) && rot.lados >= 6 && rot.vertices.includes('1') && rot.vertices.includes('4'),
            'rótulos com perímetro, lados e vértices: ' + JSON.stringify(rot));
        await marcarRotulos(OPCOES);   // volta ao padrão
        afirmar.igual((await rotulos()).lados, 0, 'opções desmarcadas');
        // Nome (Configurações > Rótulos), no botão Rótulos: número da linha (o Nº da tabela) e sem rótulo (só as medidas)
        const nomeFeicao = async (v) => {
            await page.click('#settings-btn');
            await page.waitForSelector('#settings-dialog[open]');
            await page.click('#settings-tab-rotulos');
            await escolher(page, 'rot-nome', v);
            await page.click('#settings-close');
            await page.waitForTimeout(300);
        };
        await nomeFeicao('linha');
        rot = await rotulos();
        afirmar.ok(rot.area.some(t => /^1 \d+,\d+ ha$/.test(t)) && !rot.area.some(t => /Lote 1/.test(t)), 'Nome da feição = Número da linha: ' + JSON.stringify(rot));
        await nomeFeicao('nenhum');
        rot = await rotulos();
        afirmar.ok(rot.area.length && rot.area.every(t => /^\d+,\d+ ha$/.test(t)), 'Sem rótulo: só a área: ' + JSON.stringify(rot));
        await nomeFeicao('camada');
        afirmar.ok((await rotulos()).area.some(t => /^Lote 1 /.test(t)), 'Definido na camada: volta o nome');
        await tocarRotulos('rotulos', 'medidas');
        await page.waitForTimeout(200);
        afirmar.igual(await page.evaluate(() => document.querySelectorAll('.rotulo-mapa').length), 0, 'rótulos desligados');

        // sair da edição (botão Editar) pergunta; Salvar grava na camada
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.pergunta-dialog[open]');
        await page.click('.pergunta-dialog[open] .br-button.primary');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        const depois = await estado();
        afirmar.ok(!depois.editando && depois.n === 0 && ['pan', 'selecionar'].includes(depois.ferramenta), 'fora da edição: desenho vazio, só Pan ou Selecionar: ' + depois.ferramenta);
        afirmar.igual(depois.camadas, ['Lotes:poligono:2'], 'camada salva com as 2 partes');
        afirmar.ok(await page.isDisabled('#ferr-poligono'), 'ferramentas inativas fora da edição');

        // propriedades da camada (ferramenta da lista): nome, padrão, cor, largura, preenchimento e transparência
        await page.click('.camada-item[data-camada] .queue-item-edit');
        await page.waitForSelector('#camada-dialog[open]');
        afirmar.ok(!(await page.$('#camada-resumo')) && await page.isHidden('#camada-tamanho-bloco') && await page.isHidden('#camada-ponto-bloco') && await page.isVisible('#camada-transp-bloco') && await page.isVisible('#camada-previa'), 'janela da camada de polígonos (com a prévia do estilo)');
        await page.fill('#camada-nome', 'Lotes A');
        await page.fill('#camada-cor', '#00ff00');
        const nomesCampos = await page.$$eval('#camada-dialog label', ls => ls.filter(l => l.offsetParent).map(l => l.textContent.trim()));
        afirmar.igual(nomesCampos, ['Nome', 'Padrão do traço', 'Largura do traço (px)', 'Cor do traço', 'Transparência do traço (%)', 'Cor do preenchimento', 'Transparência do preenchimento (%)', 'Rótulo'], 'campos comuns aos três apps e, no fim, o rótulo');
        afirmar.igual(await page.evaluate(() => [...document.getElementById('camada-rotulo').options].map(o => [o.value, o.text, o.selected])),
            [['nome', 'Nome', true], ['observacao', 'Observação', false]], 'Rótulo: as colunas da camada, padrão a primeira (Nome)');
        afirmar.ok(await page.evaluate(() => { const p = document.getElementById('camada-previa').getBoundingClientRect(), n = document.getElementById('camada-nome').getBoundingClientRect();
            return p.top >= document.getElementById('camada-rotulo-bloco').getBoundingClientRect().bottom && Math.abs(p.width - n.width) <= 1; }), 'prévia na última linha, na largura do Nome');
        afirmar.ok(await page.evaluate(() => ['largura', 'transp', 'transp-traco', 'tamanho'].every(n => document.getElementById('camada-' + n).closest('.numero-campo'))), 'campos numéricos com o componente comum (setas)');
        await page.fill('#camada-largura', '4');
        await page.fill('#camada-transp', '60');
        await page.evaluate(() => { const s = document.getElementById('camada-padrao'); s.value = 'poligono-tracejado'; s.dispatchEvent(new Event('change')); });
        afirmar.ok(/stroke-dasharray/.test(await page.innerHTML('#camada-previa')), 'prévia com o traço tracejado');
        await page.evaluate(() => { const s = document.getElementById('camada-rotulo'); s.value = 'observacao'; s.dispatchEvent(new Event('change', { bubbles: true })); });
        await page.click('#camada-salvar');
        const estilo = await page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            const c = state.camadas[0], p = __formas(`camada-${c.id}`)[0];
            return { nome: c.nome, cor: c.cor, espessura: c.espessura, padrao: c.padrao, transparencia: c.transparencia, mapa: p && [p.getAttribute('stroke'), p.getAttribute('stroke-width'), p.getAttribute('stroke-dasharray'), p.getAttribute('fill-opacity')] };
        });
        afirmar.igual(estilo, { nome: 'Lotes A', cor: '#00ff00', espessura: 4, padrao: 'poligono-tracejado', transparencia: 60, mapa: ['#00ff00', '4', '20 10', '0.4'] }, 'estilo salvo e aplicado no mapa');
        // com Nome = Número da linha ou Sem rótulo, o campo Rótulo das propriedades fica inativo
        const campoRotulo = async () => {
            await page.click('.camada-item[data-camada] .queue-item-edit');
            await page.waitForSelector('#camada-dialog[open]');
            const inativo = await page.isDisabled('#camada-rotulo-ds');
            await page.click('#camada-cancelar');
            return inativo;
        };
        afirmar.ok(!(await campoRotulo()), 'Nome da feição definido na camada: campo Rótulo ativo');
        await nomeFeicao('linha');
        afirmar.ok(await campoRotulo(), 'Número da linha: campo Rótulo inativo');
        await nomeFeicao('nenhum');
        afirmar.ok(await campoRotulo(), 'Sem rótulo: campo Rótulo inativo');
        await nomeFeicao('camada');
        afirmar.ok(!(await campoRotulo()), 'de volta a Definido nas propriedades: campo Rótulo ativo');

        // Rótulo = Observação: o rótulo do mapa mostra a observação, não o nome (nem o nome da camada)
        const textos = await page.evaluate(async () => {
            const { state, bus } = await import('./js/nucleo/aplicativo-estado.js');
            const c = state.camadas[0];
            window.__props = c.feicoes.map(f => ({ ...f.properties }));
            c.feicoes.forEach((f, i) => { f.properties.nome = 'Nome ' + i; f.properties.observacao = 'Obs ' + i; });
            bus.emit('camadas');
            return { rotulo: c.rotulo };
        });
        afirmar.igual(textos.rotulo, 'observacao', 'coluna do rótulo guardada na camada');
        await page.click('.camada-item[data-camada] .queue-item-name');
        await tocarRotulos('rotulos');
        await page.waitForSelector('.rotulo-mapa strong', { state: 'attached' });
        const textosRotulo = await page.$$eval('.rotulo-mapa strong', ls => ls.map(l => l.textContent).sort());
        afirmar.ok(textosRotulo.length > 0 && textosRotulo.every(t => /^Obs \d$/.test(t)), 'rótulos com a observação: ' + textosRotulo.join(', '));
        await tocarRotulos('rotulos');
        await page.evaluate(async () => {   // devolve nome e observação, que o resto do teste confere
            const { state, bus } = await import('./js/nucleo/aplicativo-estado.js');
            state.camadas[0].feicoes.forEach((f, i) => { f.properties = window.__props[i]; });
            bus.emit('camadas');
        });

        // camada KML: propriedades só de leitura e centroide
        const arq = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'emimap-')), 'fazenda.kml');
        fs.writeFileSync(arq, KML);
        await page.setInputFiles('#camadas-arquivo', arq);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        await page.waitForTimeout(100);   // o quadro com o mapa enquadrado
        const alvo = await page.evaluate(() => { const r = __formas('camada-')[0].getBoundingClientRect(); return [r.x + r.width / 2 + 20, r.y + r.height / 2 + 20]; });
        afirmar.igual(await menu(...alvo), ['Propriedades', 'Copiar coordenada daqui', 'Copiar feição', 'Criar centroide', 'Criar buffer', 'Criar camada da seleção'], 'menu da feição da camada selecionada, fora da edição (com Criar camada da seleção, sem Excluir feição)');
        await itemMenu('Propriedades');
        await page.waitForSelector('.propriedades-dialog[open]');
        afirmar.ok(!(await page.$('.propriedades-dialog input')), 'propriedades sem campos fora da edição');
        await page.click('.propriedades-dialog .br-button.primary');
        await menu(...alvo);
        await itemMenu('Criar centroide');
        await page.click('#centroide-ok');
        await page.waitForTimeout(300);
        afirmar.igual((await estado()).camadas, ['fazenda (centroide):ponto:1', 'fazenda:poligono:1', 'Lotes A:poligono:2'], 'centroide em "fazenda (centroide)", camada de pontos');

        // editar a camada KML (selecionar na lista e Editar), excluir a feição pelo menu e descartar
        await page.click('.camada-item[data-camada]:nth-child(2) .queue-item-name');
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.camada-em-edicao', { state: 'attached' });   // a lista pode estar em outra aba
        afirmar.igual((await estado()).editando, 'fazenda', 'editando a camada do arquivo');
        await menu(...alvo);
        await itemMenu('Excluir feição');
        afirmar.igual((await estado()).n, 0, 'feição excluída pelo menu');
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.pergunta-dialog[open]');
        afirmar.igual(await page.evaluate(() => [...document.querySelectorAll('.pergunta-dialog[open] .br-modal-footer .br-button')].map(b => b.textContent.trim())), ['Descartar alterações', 'Salvar'], 'botões de "Salvar a edição?"');
        afirmar.igual(await page.innerText('.pergunta-dialog[open] .pergunta-texto'), 'Deseja salvar as alterações na camada "fazenda"?', 'a pergunta, com o nome da camada');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        afirmar.ok((await estado()).editando === 'fazenda' && (await estado()).n === 0, 'fechar a janela (Esc) continua a edição');
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.pergunta-dialog[open]');
        await page.click('.pergunta-dialog[open] .br-button:has-text("Descartar alterações")');
        await page.waitForTimeout(300);
        afirmar.igual((await estado()).camadas[1], 'fazenda:poligono:1', 'descartar mantém a camada como estava');

        // trilha na lista
        await page.evaluate(async () => {
            const { bus, state } = await import('./js/nucleo/aplicativo-estado.js');
            state.trilha = [{ lat: -7.1, lon: -34.9, precisao: 4, t: 1 }, { lat: -7.1009, lon: -34.9, precisao: 4, t: 2 }];
            bus.emit('trilha', state.trilha);
        });
        afirmar.ok(/Trilha do GPS\s+Linha · 2 pontos · 99,\d\d m/.test(await page.innerText('.camada-trilha')), 'trilha na lista: ' + await page.innerText('.camada-trilha'));

        // guardar e ler de novo; exportar a camada selecionada
        await page.waitForTimeout(300);
        await page.reload();
        await mapaPronto(page);
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length >= 3);
        afirmar.igual((await estado()).camadas, ['fazenda (centroide):ponto:1', 'fazenda:poligono:1', 'Lotes A:poligono:2'], 'camadas voltam ao recarregar');
        await page.click('.camada-item[data-camada]:nth-child(3) .queue-item-name');

        // tabela de atributos da camada selecionada: linhas, medidas, escolher e enquadrar a feição, editar, criar coluna e salvar
        const tabela = () => page.evaluate(async () => {
            const { state } = await import('./js/nucleo/aplicativo-estado.js');
            return { titulo: document.getElementById('tabela-titulo').innerText, aberta: !document.getElementById('tabela').hidden, linhas: document.querySelectorAll('#tabela-corpo .tabela-linha').length,
                colunas: [...document.querySelectorAll('#tabela-cabecalho th')].map(t => t.innerText.trim()).filter(Boolean),
                campos: document.querySelectorAll('#tabela-corpo .tabela-campo').length, atual: state.feicaoAtual && state.feicaoAtual.chave,
                inativos: ['enquadrar', 'editar', 'criar-coluna'].filter(b => document.getElementById('tabela-' + b).disabled) };
        });
        let tab = await tabela();
        afirmar.ok(!tab.aberta && tab.linhas === 0, 'fechada, a tabela não é montada');
        await aba(page, 'tabela');
        tab = await tabela();
        afirmar.ok(tab.aberta && tab.titulo === 'Tabela: Lotes A' && tab.linhas === 2 && tab.campos === 0 && await page.evaluate(() => document.querySelector('.painel-aba[data-parte="tabela"]').classList.contains('ativa')), 'tabela da camada selecionada: ' + JSON.stringify(tab));
        afirmar.igual(tab.colunas, ['Nº', 'Nome', 'Observação', 'Área', 'Perímetro'], 'colunas da tabela');
        afirmar.igual(tab.inativos, ['enquadrar', 'criar-coluna'], 'fora da edição e sem feição escolhida, só Editar ativo');
        afirmar.ok(!(await page.$('#tabela-criar-linha')) && !(await page.$('#tabela-excluir')), 'sem os botões Criar linha e Excluir');
        afirmar.ok(/^\d+,\d+ ha$/.test(await page.innerText('#tabela-corpo .tabela-linha .col-calculada')), 'área na tabela');
        await page.click('#tabela-corpo .tabela-linha:nth-child(1) .col-numero');
        afirmar.igual((await tabela()).atual, 0, 'linha escolhida = feição atual');
        afirmar.ok(await page.evaluate(() => [...__formas('camada-')].some(p => p.getAttribute('stroke') === '#f5f52d')), 'feição atual destacada no mapa');
        // a cor da feição selecionada (Configurações > Desenho) vale também fora da edição, na hora
        const corSelecao = (c) => page.evaluate((v) => { const i = document.getElementById('des-cor-selecao'); i.value = v; i.dispatchEvent(new Event('input')); return new Promise(ok => setTimeout(ok, 200)); }, c);
        await corSelecao('#00ff00');
        const tracos = await page.evaluate(() => [...__formas('camada-')].map(p => p.getAttribute('stroke')));
        afirmar.ok(tracos.includes('#00ff00') && !tracos.includes('#f5f52d'), 'fora da edição, a feição selecionada na cor escolhida: ' + tracos.join());
        await corSelecao('#f5f52d');
        // Enquadrar feição: tocar na linha não move o mapa; o botão (ativo com a feição escolhida) a enquadra
        // (a feição destacada é o caminho amarelo; o tamanho dele na tela mostra o enquadramento)
        const destaque = () => page.evaluate(() => { const p = [...__formas('camada-')].find(x => x.getAttribute('stroke') === '#f5f52d');
            const r = p.getBoundingClientRect(); return Math.round(Math.max(r.width, r.height)); });
        await page.focus('#mapa');
        for (let i = 0; i < 4; i++) { await page.keyboard.press('Minus'); await page.waitForTimeout(350); }
        const longe = await destaque();
        await page.click('#tabela-corpo .tabela-linha:nth-child(1) .col-numero');
        await page.waitForTimeout(300);
        afirmar.igual(await destaque(), longe, 'tocar na linha não move o mapa');
        afirmar.igual((await tabela()).inativos, ['criar-coluna'], 'com a feição escolhida, Enquadrar ativo');
        await page.click('#tabela-enquadrar');
        await page.waitForTimeout(600);
        const perto = await destaque();
        afirmar.ok(perto > longe * 4, `Enquadrar feição leva o mapa até ela (${longe} → ${perto} px)`);
        await page.click('#tabela-editar');
        await page.waitForSelector('.camada-em-edicao', { state: 'attached' });   // a lista pode estar em outra aba
        tab = await tabela();
        afirmar.ok(tab.campos === 4 && tab.inativos.length === 0 && typeof tab.atual === 'string', 'em edição, células editáveis e a feição escolhida continua escolhida (Excluir ativo): ' + JSON.stringify(tab));
        afirmar.ok(await page.evaluate(() => document.querySelector('#tabela-corpo .tabela-linha:nth-child(1)').classList.contains('is-atual')), 'linha 1 continua marcada');
        await page.click('#tabela-criar-coluna');
        await page.waitForSelector('#coluna-dialog[open]');
        await page.fill('#coluna-nome', 'Matrícula');
        await page.evaluate(() => { const s = document.getElementById('coluna-tipo'); s.value = 'numero'; s.dispatchEvent(new Event('change')); });
        await page.click('#coluna-ok');
        tab = await tabela();
        afirmar.ok(tab.colunas.includes('matricula') && tab.campos === 6, 'coluna criada: ' + JSON.stringify(tab));
        await page.evaluate(() => document.querySelectorAll('#tabela-corpo .tabela-linha').forEach(tr => { tr.marca = true; }));
        await page.fill('#tabela-corpo .tabela-linha:nth-child(1) .tabela-campo[data-coluna="matricula"]', '12,5');
        await page.press('#tabela-corpo .tabela-linha:nth-child(1) .tabela-campo[data-coluna="matricula"]', 'Enter');
        afirmar.igual(await page.evaluate(() => [...document.querySelectorAll('#tabela-corpo .tabela-linha')].map(tr => !!tr.marca)), [false, true], 'só a linha mudada é trocada');
        await page.fill('#tabela-corpo .tabela-linha:nth-child(2) .tabela-campo[data-coluna="matricula"]', 'abc');
        await page.press('#tabela-corpo .tabela-linha:nth-child(2) .tabela-campo[data-coluna="matricula"]', 'Enter');
        afirmar.ok(/"abc" não é um número/.test(await toast()), 'número inválido recusado: ' + await toast());
        afirmar.ok(await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.pendente), 'atributo mudado: pendente');
        await salvarEdicao(page);
        await page.waitForTimeout(200);
        const salvos = await page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); const c = state.camadas.find(x => x.nome === 'Lotes A'); return { campos: c.campos, valores: c.feicoes.map(f => f.properties.matricula ?? '') }; });
        afirmar.igual(salvos, { campos: [{ nome: 'matricula', tipo: 'numero' }], valores: [12.5, ''] }, 'coluna e valor salvos na camada');
        afirmar.ok(!(await page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.pendente)), 'depois de salvar, nada pendente');
        afirmar.ok(!(await page.$('#tabela .col-marcar, #tabela .tabela-marcar')), 'sem a coluna de marcar linhas');
        await page.click('#tabela-editar');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        // Identificar feição: no lugar da tabela (um botão desliga o outro), os campos numa coluna; Editar liga e desliga a edição
        await aba(page, 'identificar');
        afirmar.ok(await page.isHidden('#tabela') && await page.isVisible('#identificar') && await page.evaluate(() => !document.querySelector('.painel-aba[data-parte="tabela"]').classList.contains('ativa')
            && document.querySelector('.painel-aba[data-parte="identificar"]').classList.contains('ativa')), 'aba Identificar: no lugar da tabela');
        await page.evaluate(async () => {
            const { state, bus } = await import('./js/nucleo/aplicativo-estado.js');
            state.feicaoAtual = { camada: state.camadas.find(c => c.nome === 'Lotes A').id, chave: 1 };
            bus.emit('feicao-atual', state.feicaoAtual);
        });
        const ident = () => page.evaluate(() => [...document.querySelectorAll('#identificar-corpo tr')].map(tr => [tr.querySelector('th').innerText.trim(), tr.querySelector('input') ? 'campo:' + tr.querySelector('input').value : tr.querySelector('td').innerText.trim()]));
        let id1 = await ident();
        afirmar.igual(id1.map(x => x[0]), ['Nome', 'Observação', 'matricula', 'Área', 'Perímetro'], 'campos da feição numa coluna: ' + JSON.stringify(id1));
        afirmar.ok(/^Lotes A: feição 2$/.test(await page.innerText('#identificar-titulo')) && /ha$/.test(id1[3][1]), 'título e área');
        await page.click('#identificar-editar');
        await page.waitForSelector('.camada-em-edicao', { state: 'attached' });   // a lista pode estar em outra aba
        await page.waitForSelector('#identificar-corpo .tabela-campo');
        id1 = await ident();
        afirmar.ok(id1.slice(0, 3).every(x => x[1].startsWith('campo:')) && !id1[3][1].startsWith('campo:'), 'Editar: campos editáveis, medidas só leitura');
        await page.fill('#identificar-corpo .tabela-campo[data-coluna="matricula"]', '7,5');
        await page.click('#identificar-editar');
        await page.click('.pergunta-dialog[open] .br-button.primary');   // Salvar a edição?
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        const salvoId = await page.evaluate(async () => { const { state } = await import('./js/nucleo/aplicativo-estado.js'); return state.camadas.find(c => c.nome === 'Lotes A').feicoes[1].properties.matricula; });
        id1 = await ident();
        afirmar.ok(salvoId === 7.5 && id1[2][1] === '7,5', 'Salvar grava na feição, termina a edição e volta à leitura, com a mesma feição: ' + JSON.stringify(id1));
        await aba(page, 'tabela');
        afirmar.ok(await page.isVisible('#tabela') && await page.isHidden('#identificar'), 'aba Tabela: no lugar do Identificar');
        await aba(page, 'camadas');
        afirmar.ok(await page.isHidden('#tabela') && await page.isHidden('#identificar') && await page.isVisible('.card-camadas .queue-container'), 'aba Camadas: só a lista');

        // exportar pelo menu do rodapé
        await page.click('#exportar-btn');
        await page.waitForSelector('#exportar-menu:not([hidden])');
        const itensExportar = await page.evaluate(() => [...document.querySelectorAll('#exportar-menu .br-item')].map(b => `${b.textContent}|${b.disabled}|${b.title}`));
        afirmar.ok(itensExportar.length === 4 && /^Salvar todas\|/.test(itensExportar[3]) && /^Camada em GeoJSON\|false/.test(itensExportar[0]) && /^Camada em KML\|false\|$/.test(itensExportar[1]) && /^Trilha em GPX\|/.test(itensExportar[2]), 'menu Salvar: ' + JSON.stringify(itensExportar));
        const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportar-geojson')]);
        afirmar.igual(dl.suggestedFilename().replace(/\d{4}-\d\d-\d\d/, 'DATA'), 'lotes-a-DATA.geojson', 'nome do arquivo');
        const gj = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
        afirmar.ok(gj.features.length === 2 && gj.features.every(f => f.geometry.type === 'MultiPolygon') && gj.features.some(f => f.properties.nome === 'Lote 1' && f.properties.area_ha > 0) && gj.features.some(f => f.properties.matricula === 12.5), 'GeoJSON exportado: ' + JSON.stringify(gj.features.map(f => f.properties)));

        // Criar camada da seleção: a feição em edição vai para uma camada nova; a original não muda
        await tocarFerramenta(page, 'editar');
        await page.waitForSelector('.camada-em-edicao', { state: 'attached' });   // a lista pode estar em outra aba
        const alvoLote = await page.evaluate(() => { const r = [...__formas()].filter(p => p.getAttribute('stroke') === '#ff7a00').map(p => p.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return [r.x + r.width / 2, r.y + r.height / 2]; });
        await menu(...alvoLote);
        await itemMenu('Criar camada da seleção');
        await page.waitForTimeout(300);
        afirmar.igual((await estado()).camadas, ['Lotes A (seleção):poligono:1', 'fazenda (centroide):ponto:1', 'fazenda:poligono:1', 'Lotes A:poligono:2'], 'camada criada da seleção');
        afirmar.igual((await estado()).editando, 'Lotes A', 'a edição continua na camada original');
        afirmar.igual(await page.innerText('.camada-item.active .camada-titulo'), 'Lotes A (seleção)', 'a camada criada fica selecionada');
        await page.click('.camada-em-edicao .queue-item-name');   // Editar vale para a selecionada: volta à em edição para sair dela
        await tocarFerramenta(page, 'editar');
        await page.waitForFunction(() => !document.querySelector('.camada-em-edicao'));
        afirmar.semErros(erros);
        await page.close();
    }
};

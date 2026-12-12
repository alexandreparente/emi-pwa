const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Composições de bandas STAC (ESPECIFICACAO F07 regra 12, F11-US05): fórmula sem eval, bandas do item (nome comum ou
 * chave, escala e deslocamento), receitas que o item permite, combinação RGB e índice, receitas oficiais e do usuário
 * (Configurações > Composições). Roda no Node. */
const importar = (rel) => import(pathToFileURL(path.join(RAIZ, rel)).href);

module.exports = {
    nome: 'STAC: composições coloridas e índices',
    async run() {
        const { analisarFormula } = await importar('js/nucleo/raster/expressao.js');
        const { normalizeItem, legendaValores, rotuloBanda } = await importar('js/nucleo/stac/client.js');
        const { validarReceita, receitasDisponiveis, itemComComposicao, bandasDaReceita, recursoDaBanda, recursoEquivalente, resolverRampas, rampaDasCores, rampaPadrao } = await importar('js/nucleo/stac/composicoes.js');
        const { combinarRgb, combinarIndice, rampa } = await importar('js/nucleo/raster/composicao.js');
        const { warpBanda } = await importar('base/nucleo/raster/warp.js');
        const { sanitizeComposicao, composicaoParaReceita, LIMITS } = await importar('js/persistencia/itens-usuario.js');

        // fórmula: precedência, parênteses, sinal, divisão por zero e erros legíveis
        const f = analisarFormula('(nir - red) / (nir + red)');
        afirmar.igual(f.nomes, ['nir', 'red'], 'nomes da fórmula');
        afirmar.perto(f.avaliar({ nir: 0.5, red: 0.1 }), 0.6667, 1e-3, 'NDVI');
        afirmar.igual(analisarFormula('2 + nir * 3').avaliar({ nir: 2 }), 8, 'multiplicação antes da soma');
        afirmar.igual(analisarFormula('-nir * -2').avaliar({ nir: 2 }), 4, 'sinal negativo');
        afirmar.ok(Number.isNaN(analisarFormula('nir / red').avaliar({ nir: 1, red: 0 })), 'divisão por zero vira NaN');
        for (const ruim of ['', 'nir +', '(nir', 'nir)', '2 * 3', 'nir $ red', 'alert(1)', 'nir red']) afirmar.ok(!analisarFormula(ruim).ok, `fórmula inválida aceita: "${ruim}"`);
        const fonteJs = fs.readFileSync(path.join(RAIZ, 'js/nucleo/raster/expressao.js'), 'utf8');
        afirmar.ok(!/\beval\s*\(|new Function/.test(fonteJs.replace(/\/\*[\s\S]*?\*\//g, '')), 'a fórmula não pode usar eval nem new Function (CSP do aplicativo)');

        // receitas: validação
        afirmar.ok(validarReceita({ nome: 'X', tipo: 'rgb', bandas: ['nir', 'red', 'green'] }).ok, 'RGB válida');
        afirmar.ok(!validarReceita({ nome: 'X', tipo: 'rgb', bandas: ['nir', 'red'] }).ok, 'RGB com duas bandas');
        afirmar.ok(!validarReceita({ nome: 'X', tipo: 'indice', formula: 'nir', min: 1, max: 0, cores: ['#000000', '#ffffff'] }).ok, 'mínimo maior que o máximo');
        afirmar.ok(!validarReceita({ nome: 'X', tipo: 'indice', formula: 'nir', min: 0, max: 1, cores: 'vermelho, azul' }).ok, 'cor inválida');
        afirmar.igual(validarReceita({ nome: 'X', tipo: 'indice', formula: 'nir', min: 0, max: 1, cores: '#AA0000, #00aa00' }).receita.cores, ['#aa0000', '#00aa00'], 'cores em texto, minúsculas');

        // bandas do item: nome comum (STAC 1.0 e 1.1), chave, escala/deslocamento; JP2 e RGB não servem de banda
        const tif = 'image/tiff; application=geotiff; profile=cloud-optimized';
        const item = normalizeItem({ id: 'S2', assets: {
            red: { href: 'https://s3/red.tif', type: tif, 'eo:bands': [{ common_name: 'red' }], 'raster:bands': [{ scale: 0.0001, offset: -0.1, nodata: 0 }] },
            'red-jp2': { href: 'https://s3/red.jp2', type: 'image/jp2', 'eo:bands': [{ common_name: 'red' }] },
            B03: { href: 'https://s3/B03.tif', type: tif, bands: [{ 'eo:common_name': 'green' }] },
            B08: { href: 'https://s3/B08.tif', type: tif, 'eo:bands': [{ common_name: 'nir' }] },
            visual: { href: 'https://s3/TCI.tif', type: tif, 'eo:bands': [{ common_name: 'red' }, { common_name: 'green' }, { common_name: 'blue' }] },
        } });
        const red = item.recursos.find(r => r.chave === 'red');
        afirmar.igual([red.nomes, red.escala, red.desloc, red.nodata], [['red'], 0.0001, -0.1, 0], 'nome comum, escala, deslocamento e nodata');
        afirmar.igual(recursoDaBanda(item, 'red').chave, 'red', 'banda pelo nome comum, sem o JP2');
        afirmar.igual(recursoDaBanda(item, 'green').chave, 'B03', 'nome comum do STAC 1.1 (bands)');
        afirmar.igual(recursoDaBanda(item, 'b08').chave, 'B08', 'banda pela chave, sem diferenciar maiúsculas');
        afirmar.igual(recursoDaBanda(item, 'blue'), null, 'o recurso RGB não serve de banda');

        // receitas oficiais e as que o item permite
        // rampas de cores do catálogo: ids únicos, 2 a 8 cores #rrggbb, sequenciais e divergentes; as receitas citam a rampa pelo id
        const json = JSON.parse(fs.readFileSync(path.join(RAIZ, 'itens/stac/composicoes.json'), 'utf8'));
        json.rampas = JSON.parse(fs.readFileSync(path.join(RAIZ, 'itens/rampas/rampas.json'), 'utf8')).rampas;
        afirmar.ok(!JSON.parse(fs.readFileSync(path.join(RAIZ, 'itens/stac/composicoes.json'), 'utf8')).rampas, 'rampas em itens/rampas/, não em composicoes.json');
        afirmar.igual(new Set(json.rampas.map(r => r.id)).size, json.rampas.length, 'ids das rampas repetidos');
        json.rampas.forEach(r => afirmar.ok(['sequencial', 'divergente'].includes(r.tipo) && r.cores.length >= 2 && r.cores.length <= 8 && r.cores.every(c => /^#[0-9a-f]{6}$/i.test(c)), `rampa inválida: ${r.id}`));
        afirmar.ok(json.composicoes.filter(r => r.tipo === 'indice').every(r => r.rampa && !r.cores && (!r.diferenca || r.diferenca.rampa)), 'receitas do catálogo citam a rampa pelo id');
        const oficiais = resolverRampas(json.composicoes, json.rampas);
        afirmar.igual(oficiais.find(r => r.id === 'ndvi').cores, json.rampas.find(r => r.id === 'vegetacao').cores, 'id da rampa vira as cores');
        afirmar.igual(oficiais.find(r => r.id === 'nbr').diferenca.cores, json.rampas.find(r => r.id === 'severidade-usgs').cores, 'também na diferença (dNBR na Severidade USGS)');
        // vegetação seca (caatinga): NBR2 e MIRBI na rampa com limiar; o MIRBI cresce com a queima, e a diferença usa a rampa invertida
        const seca = json.rampas.find(r => r.id === 'queima-vegetacao-seca'), inv = json.rampas.find(r => r.id === 'queima-vegetacao-seca-invertida');
        afirmar.igual(inv.cores, [...seca.cores].reverse(), 'rampa invertida tem as cores ao contrário');
        afirmar.igual(oficiais.find(r => r.id === 'nbr2').diferenca.cores, seca.cores, 'dNBR2 na rampa Queima em vegetação seca');
        const mirbi = oficiais.find(r => r.id === 'mirbi');
        afirmar.ok(mirbi.cores.join() === seca.cores.join() && mirbi.diferenca.cores.join() === inv.cores.join() && mirbi.diferenca.max <= 0.25, 'MIRBI: índice na rampa, diferença (negativa na queima) na invertida');
        afirmar.igual(rampaPadrao(json.rampas, 'divergente').id, 'severidade-usgs', 'Severidade USGS é a rampa padrão da diferença');
        afirmar.ok(!validarReceita(resolverRampas([{ ...json.composicoes.find(r => r.id === 'ndwi'), rampa: 'nao-existe' }], json.rampas)[0]).ok, 'rampa desconhecida: receita recusada');
        afirmar.igual(rampaDasCores(json.rampas, json.rampas[2].cores.map(c => c.toUpperCase())).id, json.rampas[2].id, 'rampa achada pelas cores');
        afirmar.igual([rampaPadrao(json.rampas, 'sequencial').tipo, rampaPadrao(json.rampas, 'divergente').tipo], ['sequencial', 'divergente'], 'rampa padrão de cada uso');
        oficiais.forEach(r => afirmar.ok(validarReceita(r).ok, `receita oficial inválida: ${r.id} (${validarReceita(r).erro})`));
        afirmar.igual(new Set(oficiais.map(r => r.id)).size, oficiais.length, 'ids das receitas oficiais repetidos');
        const disp = receitasDisponiveis(item, oficiais);
        afirmar.igual(disp.map(d => d.receita.id), ['falsa-cor', 'ndvi', 'ndwi'], 'receitas com todas as bandas no item');
        // equivalência: o Landsat chama o infravermelho próximo de nir08; NDVI, falsa cor e NBR aparecem com ele
        const catalogo = JSON.parse(fs.readFileSync(path.join(RAIZ, 'itens/stac/composicoes.json'), 'utf8'));
        afirmar.igual(catalogo.equivalencias.nir, ['nir08'], 'nir → nir08');
        const landsat = normalizeItem({ id: 'LC09', assets: Object.fromEntries(['blue', 'green', 'red', 'nir08', 'swir16', 'swir22'].map(b => [b, { href: `https://s3/${b}.tif`, type: tif, 'eo:bands': [{ common_name: b }], 'raster:bands': [{ scale: 0.0000275, offset: -0.2 }] }])) });
        afirmar.igual(receitasDisponiveis(landsat, oficiais).map(d => d.receita.id), ['cor-natural', 'infravermelho-curto', 'nbr2', 'mirbi'], 'sem equivalência o Landsat perde o que usa NIR (NBR2 e MIRBI só usam SWIR)');
        const dispL = receitasDisponiveis(landsat, oficiais, catalogo.equivalencias);
        afirmar.igual(dispL.map(d => d.receita.id), oficiais.map(r => r.id), 'com equivalência, todas as receitas no Landsat');
        afirmar.igual(dispL.find(d => d.receita.id === 'nbr').fontes.nir.chave, 'nir08', 'a fórmula com nir recebe a banda nir08');
        const s2 = normalizeItem({ id: 'S2', assets: { B08: { href: 'https://s3/B08.tif', type: tif, 'eo:bands': [{ common_name: 'nir' }] }, B8A: { href: 'https://s3/B8A.tif', type: tif, 'eo:bands': [{ common_name: 'nir08' }] } } });
        afirmar.igual(recursoEquivalente(s2, 'nir', catalogo.equivalencias).chave, 'B08', 'com nir no item, a equivalência não entra');
        const ndvi = disp.find(d => d.receita.id === 'ndvi');
        afirmar.igual(ndvi.fontes.red, { chave: 'red', banda: 'red', href: 'https://s3/red.tif', escala: 0.0001, desloc: -0.1, nodata: 0 }, 'banda da receita');
        const comp = itemComComposicao(item, ndvi);
        afirmar.ok(!comp.recursos && comp.ativo.chave === 'NDVI' && comp.ativo.tipo === 'composicao' && comp.composicao.formula, 'item com a composição');
        afirmar.igual(bandasDaReceita(comp.composicao), ['nir', 'red'], 'bandas da composição guardada');

        // pixels: índice na rampa e RGB esticado; NaN fica transparente
        afirmar.igual(Array.from(rampa(['#000000', '#ffffff']).slice(-3)), [255, 255, 255], 'fim da rampa');
        const nir = new Float32Array([0.5, NaN, 0.3, 0.2]), vermelho = new Float32Array([0.1, 0.1, 0.3, 0.6]);
        const ind = combinarIndice({ formula: '(nir - red) / (nir + red)', min: -1, max: 1, cores: ['#000000', '#ffffff'] }, { nir, red: vermelho });
        afirmar.igual([ind[3], ind[7], ind[11]], [255, 0, 255], 'alfa do índice (pixel sem dado transparente)');
        afirmar.ok(ind[0] > ind[8] && ind[8] > ind[12], 'índice maior, cor mais clara');
        const rgb = combinarRgb([nir, vermelho, vermelho]);
        afirmar.igual([rgb[3], rgb[7]], [255, 0], 'RGB sem dado numa banda fica transparente');
        let erro = '';
        try { combinarIndice({ formula: 'nir - swir16', min: 0, max: 1, cores: ['#000000', '#ffffff'] }, { nir }); } catch (e) { erro = e.message; }
        afirmar.ok(/swir16/.test(erro), 'banda que falta no índice');

        // reamostragem de banda: valores na grade do destino, NaN fora da imagem
        const src = new Float32Array([1, 2, 3, 4]), id = (e, n) => [e, n];
        const w = warpBanda(src, 2, 2, { x0: 0, y0: 2, dx: 1, dy: -1 }, [0, 0, 4, 2], 4, 2, id, 4, 'vizinho');
        afirmar.igual(Array.from(w).map(v => Number.isNaN(v) ? null : v), [1, 2, null, null, 3, 4, null, null], 'banda reamostrada');

        // composições do usuário: saneamento e formato de receita
        afirmar.ok(LIMITS.items.composicoes > 0, 'limite de composições do usuário');
        const u = sanitizeComposicao({ id: 'u-abc', name: ' Meu NDVI ', tipo: 'indice', formula: '(nir-red)/(nir+red)', min: '-1', max: '1', cores: ['#000000', '#ffffff'], extra: 1 });
        afirmar.igual(u, { id: 'u-abc', tipo: 'indice', formula: '(nir-red)/(nir+red)', min: -1, max: 1, cores: ['#000000', '#ffffff'], name: 'Meu NDVI' }, 'composição do usuário saneada');
        afirmar.igual(sanitizeComposicao({ id: 'u-abc', name: 'X', tipo: 'indice', formula: 'nir +', min: 0, max: 1, cores: ['#000000', '#ffffff'] }), null, 'fórmula inválida descartada');
        afirmar.igual(composicaoParaReceita(u).nome, 'Meu NDVI', 'composição do usuário como receita');

        // diferença de duas datas: receita, pares na lista, vagas do layout e antes − depois
        const L = await importar('js/nucleo/layout/imagens.js');
        const { combinarDiferenca } = await importar('js/nucleo/raster/composicao.js');
        const { permiteDiferenca, nomeDiferenca } = await importar('js/nucleo/stac/composicoes.js');
        const nbr = oficiais.find(r => r.id === 'nbr');
        afirmar.ok(permiteDiferenca(nbr) && permiteDiferenca(oficiais.find(r => r.id === 'ndvi')) && !permiteDiferenca(oficiais.find(r => r.id === 'falsa-cor')), 'NBR e NDVI formam diferença; RGB não');
        afirmar.igual(nomeDiferenca(nbr), 'dNBR', 'nome da diferença');
        afirmar.ok(!validarReceita({ ...nbr, diferenca: { min: 1, max: 0, cores: ['#000000', '#ffffff'] } }).ok, 'faixa da diferença inválida');
        const img = (dataISO, receita = nbr, bbox = [0, 0, 1, 1], extra = {}) => ({ tipo: 'stac', item: { id: dataISO, datetime: dataISO + 'T12:00:00Z', cena: 'C' + dataISO, bbox, composicao: receita, ativo: { chave: receita.nome } }, ...extra });
        const [A, B, C] = ['2026-07-07', '2026-09-13', '2026-10-01'].map(d => img(d));
        afirmar.igual(L.estadosDiferenca([A, B, C]).map(e => e.estado), ['pode', 'pode', 'pode'], 'três vizinhas livres podem ligar');
        afirmar.igual(L.estadosDiferenca([A, img('2026-01-01', oficiais.find(r => r.id === 'ndvi')), C]).map(e => e.estado), ['inativo', 'inativo', 'inativo'], 'composições diferentes não formam par');
        afirmar.igual(L.estadosDiferenca([A, img('2026-07-07')])[0], { estado: 'inativo', aviso: 'as duas cenas são da mesma data' }, 'mesma data: aviso e sem par');
        afirmar.igual(L.estadosDiferenca([A, img('2026-09-13', nbr, [5, 5, 6, 6])])[0].aviso, 'as cenas não se sobrepõem', 'cenas sem sobreposição: aviso');
        const ligadas = L.alternarLigacao([A, B, C], 0);
        afirmar.ok(ligadas[0].ligada && !ligadas[1].ligada, 'a marca fica na imagem de cima');
        afirmar.igual(L.estadosDiferenca(ligadas).map(e => e.estado), ['ligada', 'ligada', 'inativo'], 'cada imagem entra em um par só (A–B ligadas, C sem par)');
        afirmar.igual(L.vagasDoLayout(ligadas).map(v => [v.i, !!v.par]), [[0, true], [2, false]], 'o par ocupa uma vaga do layout');
        afirmar.igual([0, 1, 2].map(i => L.vagaDaImagem(ligadas, i)), [0, 0, 1], 'vaga de cada imagem da lista');
        afirmar.ok(!L.alternarLigacao(ligadas, 1)[0].ligada, 'clicar de novo desliga');
        const movidas = L.limparLigacoes(L.moverImagem(ligadas, 1, 1));
        afirmar.ok(movidas.every(im => !im.ligada), 'tirada de sequência, a ligação some (A não liga sozinha com C)');
        afirmar.igual(L.estadosDiferenca(L.moverImagem(ligadas, 1, 1)).map(e => e.estado), ['pode', 'pode', 'pode'], 'sem limpar, a marca velha é ignorada');
        // o par ligado é um bloco: as setas movem as duas juntas, e o par passa por cima de outro par inteiro (F07-CA18)
        const D = img('2026-11-01'), E = img('2026-12-01');
        const comPar = L.alternarLigacao([D, A, B], 1);
        afirmar.igual(L.blocosDaLista(comPar), [{ i: 0, n: 1 }, { i: 1, n: 2 }], 'imagem sozinha e o par: dois blocos');
        const subiu = L.moverBloco(comPar, 1, -1);
        afirmar.igual(subiu.map(im => im.item.id), ['2026-07-07', '2026-09-13', '2026-11-01'], 'subir o par leva as duas juntas');
        afirmar.igual(L.estadosDiferenca(L.limparLigacoes(subiu)).map(e => e.estado), ['ligada', 'ligada', 'inativo'], 'o par continua ligado depois de mover');
        afirmar.ok(L.moverBloco(subiu, 0, -1) === subiu && L.moverBloco(subiu, 2, 1) === subiu, 'nas pontas, nada muda');
        const doisPares = L.alternarLigacao(L.alternarLigacao([A, B, D, E], 0), 2);
        afirmar.igual(L.moverBloco(doisPares, 2, -1).map(im => im.item.id), ['2026-11-01', '2026-12-01', '2026-07-07', '2026-09-13'], 'um par passa por cima do outro, inteiro');
        const card = fs.readFileSync(path.join(RAIZ, 'js/imagens/imagens-cartao.js'), 'utf8'), cssImg = fs.readFileSync(path.join(RAIZ, 'css/imagens.css'), 'utf8');
        afirmar.ok(/moverBloco\(state\.imagens/.test(card) && !/moverImagem\(state\.imagens/.test(card), 'as setas do card movem o bloco');
        afirmar.ok(/is-par-baixo/.test(card) && /presa\s*\n?\s*\?/.test(card), 'a linha de baixo do par fica sem comandos');
        afirmar.ok(/#img-lista \.queue-item\.is-ligada \{ background: var\(--ui-selecao\); \}/.test(cssImg), 'par ligado com fundo azul-claro');
        // linha da imagem no card, em duas linhas (F07-CA19): título com posição, mapa e produto; detalhe com data, origem e o que a distingue
        const falsaCor = { ...oficiais.find(r => r.id === 'falsa-cor'), fontes: { nir: { banda: 'B08' }, red: { banda: 'B04' }, green: { banda: 'B03' } } };
        const linhaComp = { tipo: 'stac', item: { id: 'S2', cena: 'S2B_X', datetime: '2024-07-01T13:00:00Z', ativo: { chave: falsaCor.nome }, composicao: falsaCor } };
        afirmar.igual(L.textoDaLinha(linhaComp, { n: 2, mapa: 'Mapa 2' }), { titulo: `2. Mapa 2 · ${falsaCor.nome}`, detalhe: '01/07/2024 · STAC · bandas B8, B4 e B3' }, 'composição: bandas no detalhe');
        const rec = { tipo: 'stac', item: { id: 'S2', cena: 'S2B_23LLF_20240701_0_L2A', datetime: '2024-07-01T13:00:00Z', ativo: { chave: 'visual' } } };
        afirmar.igual(L.textoDaLinha(rec, { n: 1, mapa: null }), { titulo: '1. Fora do layout · visual', detalhe: '01/07/2024 · STAC · S2B_23LLF_20240701_0_L2A' }, 'recurso: a cena no detalhe');
        const [pa, pb] = ligadas.slice(0, 2).map(im => ({ ...im, item: { ...im.item, composicao: { ...im.item.composicao, fontes: { nir: { banda: 'B08' }, swir22: { banda: 'B12' } } } } }));
        afirmar.igual([L.textoDaLinha(pa, { n: 1, mapa: 'Mapa 1', par: pb }).detalhe, L.textoDaLinha(pb, { n: 2, mapa: 'Mapa 1', par: pa }).detalhe], ['07/07/2026 · STAC · dNBR até 13/09/2026', '13/09/2026 · STAC · dNBR desde 07/07/2026'], 'par: a diferença no detalhe');
        afirmar.igual(L.textoDaLinha({ tipo: 'xyz', provider: { name: 'OpenStreetMap' } }, { n: 3, mapa: 'Mapa 3' }), { titulo: '3. Mapa 3 · OpenStreetMap', detalhe: 'Mapa base XYZ' }, 'mapa base XYZ');
        afirmar.igual(L.antesDepois(B, A).map(im => im.item.id), ['2026-07-07', '2026-09-13'], 'antes e depois pela data, não pela posição');
        // composição editada em Configurações chega às imagens da lista (F07-CA17): rampa, faixa e nome; o par acompanha
        const comFontes = (im) => ({ ...im, item: { ...im.item, composicao: { ...im.item.composicao, fontes: { nir: { chave: 'B08' }, swir22: { chave: 'B12' } } } } });
        const lista = L.alternarLigacao([A, B, C].map(comFontes), 0);
        afirmar.ok(L.reaplicarReceitas(lista, oficiais) === lista, 'receita igual: a mesma lista (nada a redesenhar)');
        const editada = { ...nbr, nome: 'NBR editada', cores: ['#000000', '#ff0000'], min: -1 };
        const re = L.reaplicarReceitas(lista, [editada]);
        afirmar.ok(re.every(im => im.item.composicao.cores[1] === '#ff0000' && im.item.composicao.min === -1 && im.item.ativo.chave === 'NBR editada'), 'rampa, faixa e nome novos em todas as imagens da composição');
        afirmar.igual(re[0].item.composicao.fontes.nir.chave, 'B08', 'os recursos das bandas ficam');
        afirmar.igual(L.estadosDiferenca(re).map(e => e.estado), ['ligada', 'ligada', 'inativo'], 'renomeada, o par continua ligado');
        const outrasBandas = L.reaplicarReceitas(lista, [{ ...nbr, formula: '(nir - swir16) / (nir + swir16)' }]);
        afirmar.ok(outrasBandas === lista, 'receita com outras bandas não muda a imagem (o item guardado não tem os recursos)');
        const par = L.itemDoPar(B, A);
        afirmar.igual([par.inicio.slice(0, 10), par.fim.slice(0, 10), par.ativo.chave], ['2026-07-07', '2026-09-13', 'dNBR'], 'item do par para a legenda');
        // legenda da imagem: {produto} diz a composição, o índice ou a diferença; vazio para imagem e banda
        const falsa = oficiais.find(r => r.id === 'falsa-cor');
        afirmar.igual(legendaValores(img('2026-07-07', falsa).item).produto, `, composição ${falsa.nome}`, '{produto} da composição');
        afirmar.igual(legendaValores(A.item).produto, `, índice ${nbr.nome}`, '{produto} do índice');
        afirmar.igual(legendaValores(par).produto, `, diferença dNBR do índice ${nbr.nome}`, '{produto} do par ligado');
        // bandas usadas: a designação do sensor (eo:bands name), sem prefixo do instrumento nem zero à esquerda
        afirmar.igual(['B08', 'B8A', 'OLI_B5', 'TM_B4', 'ETM_B3'].map(b => rotuloBanda({ banda: b })), ['B8', 'B8A', 'B5', 'B4', 'B3'], 'rótulo da banda');
        afirmar.igual(rotuloBanda({ chave: 'nir08' }), 'nir08', 'sem nome no STAC, a chave do recurso');
        const s2b = normalizeItem({ id: 'S2B', assets: Object.fromEntries([['nir', 'B08'], ['red', 'B04'], ['green', 'B03'], ['swir22', 'B12']].map(([k, n]) => [k, { href: `https://s3/${k}.tif`, type: tif, 'eo:bands': [{ name: n, common_name: k }] }])) });
        const l5 = normalizeItem({ id: 'LT05', assets: Object.fromEntries([['nir08', 'TM_B4'], ['red', 'TM_B3'], ['green', 'TM_B2']].map(([k, n]) => [k, { href: `https://s3/${k}.tif`, type: tif, 'eo:bands': [{ name: n, common_name: k }] }])) });
        const comBandas = (it, id) => itemComComposicao(it, receitasDisponiveis(it, oficiais, catalogo.equivalencias).find(d => d.receita.id === id));
        afirmar.igual(legendaValores(comBandas(s2b, 'falsa-cor')).produto, `, composição ${falsa.nome} das bandas B8, B4 e B3`, 'Sentinel-2: bandas na legenda');
        afirmar.igual(legendaValores(comBandas(l5, 'falsa-cor')).produto, `, composição ${falsa.nome} das bandas B4, B3 e B2`, 'Landsat 5: a mesma receita com as bandas do TM');
        afirmar.igual(legendaValores(comBandas(s2b, 'nbr')).produto, `, índice ${nbr.nome} das bandas B8 e B12`, 'índice com as bandas da fórmula');
        afirmar.ok(!/R\d+ G\d+ B\d+/.test(oficiais.map(r => r.nome).join()), 'nomes das receitas oficiais sem a numeração de um sensor');
        afirmar.igual(legendaValores({ datetime: '2026-07-07T12:00:00Z', ativo: { chave: 'TCI' } }).produto, '', 'imagem sem {produto}');
        const modelos = fs.readdirSync(path.join(RAIZ, 'itens/modelos')).filter(n => n.endsWith('.json') && n !== 'modelos.json');
        afirmar.ok(modelos.every(n => JSON.parse(fs.readFileSync(path.join(RAIZ, 'itens/modelos', n), 'utf8')).legendaImagem.includes('{produto}')), 'modelos oficiais com {produto} na legenda da imagem');
        const um = (v) => new Float32Array([v]);
        const dif = combinarDiferenca({ ...nbr, diferenca: { min: -1, max: 1, cores: ['#000000', '#ffffff'] } }, { nir: um(0.5), swir22: um(0.1) }, { nir: um(0.2), swir22: um(0.4) });
        afirmar.ok(dif[3] === 255 && dif[0] > 200, 'antes − depois positivo (queima) no fim da rampa');

        // aba de Configurações descrita e ligada
        const html = fs.readFileSync(path.join(RAIZ, 'js/ui/configuracoes/configuracoes-abas.js'), 'utf8'), app = fs.readFileSync(path.join(RAIZ, 'js/ui/configuracoes/configuracoes-composicao.js'), 'utf8');
        afirmar.ok(/id: 'composicoes', rotulo: 'Composições'/.test(html) && /fimCadastro\('composicao'/.test(html), 'aba Composições em configuracoes-abas.js');
        afirmar.ok(/selecao: \{ id: 'settings-composicao-rampa'/.test(html) && /selecao: \{ id: 'settings-composicao-dif-rampa'/.test(html) && !/composicao-(dif-)?cores/.test(html), 'rampas escolhidas em select (sem digitar cores)');
        ['', 'dif-'].forEach(p => afirmar.ok(new RegExp(`par: \\{ id: 'settings-composicao-${p}faixa', campos: \\[\\s*\\{ selecao: \\{ id: 'settings-composicao-${p}rampa'[^}]*\\} \\},\\s*\\{ id: 'settings-composicao-${p}min'[^}]*\\} \\},\\s*\\{ id: 'settings-composicao-${p}max'`).test(html), `rampa, mínimo e máximo lado a lado (${p || 'índice'})`));
        // composições do aplicativo se editam sem destruir o original: a versão do usuário as substitui, com o mesmo id
        afirmar.ok(/fixosEditaveis\('composicoes', mesclarOficiais\(hooks\.composicoes\(\), c\.composicoes/.test(app) && /items: proprios\(c\.composicoes\)/.test(app), 'lista de Composições: oficiais editáveis e só as próprias como itens do usuário');
        afirmar.ok(/composicoes: \(id\) => hooks\.composicoes\(\)\.some/.test(app), 'composições do aplicativo registradas como oficiais (edição aberta não se perde)');
        const cartao = fs.readFileSync(path.join(RAIZ, 'js/imagens/imagens-cartao.js'), 'utf8');
        afirmar.ok(/listaEfetiva\(state\.composicoesOficiais/.test(cartao), 'janela de imagens usa a lista efetiva (versão do usuário no lugar da oficial)');
        const { nome: _n, ...ndviOficial } = oficiais.find(r => r.id === 'ndvi');
        const versao = composicaoParaReceita({ ...sanitizeComposicao({ ...ndviOficial, id: 'u-abc123', name: 'NDVI', min: 0 }), substitui: 'ndvi', base: 'x' });
        afirmar.igual([versao.id, versao.nome, versao.min, 'substitui' in versao, 'base' in versao], ['ndvi', 'NDVI', 0, false, false], 'versão do usuário vira receita com o id da do aplicativo');
        afirmar.ok(/marcar: \{ id: 'settings-composicao-dif'/.test(html), 'diferença entre duas datas em caixa de marcar');
        const sel = fs.readFileSync(path.join(RAIZ, 'base/interface/componentes/govbr-ds-mod/select/select.js'), 'utf8');
        afirmar.ok(/dataset\.rampa/.test(sel) && /data-rampa/.test(app), 'select mostra a faixa da rampa (data-rampa)');
        // janela de resultados: recursos e composições em seções recolhíveis (Accordion do DS), composições fechadas
        const dlg = fs.readFileSync(path.join(RAIZ, 'js/editores/imagens/imagens-encontradas-janela.js'), 'utf8');
        afirmar.ok(/acordeaoHtml/.test(dlg) && /'im-sec-imagens': true, 'im-sec-composicoes': false, 'im-sec-indices': false, 'im-sec-outros': false, 'im-sec-detalhes': false/.test(dlg), 'áreas Imagens (aberta), Composições, Índices, Recursos e Detalhes (fechadas)');
        const ordem = ['im-sec-imagens', 'im-sec-composicoes', 'im-sec-indices', 'im-sec-outros', 'im-sec-detalhes'].map(id => dlg.indexOf(`{ id: '${id}'`));
        afirmar.ok(ordem.every((p, k) => p > 0 && (k === 0 || p > ordem[k - 1])), 'áreas nesta ordem: Imagens, Composições, Índices, Recursos, Detalhes (no fim)');
        afirmar.ok(/composicoesHtml\(it, 'rgb'\)/.test(dlg) && /composicoesHtml\(it, 'indice'\)/.test(dlg), 'composições coloridas e índices em áreas separadas');
        afirmar.ok(/ligarAcordeao\([^\n]*exclusivo: true/.test(dlg), 'áreas recolhíveis: uma aberta por vez');
        afirmar.ok(/formatDataNumerica/.test(dlg) && /rotuloCurto = \(it\) => formatDataNumerica/.test(dlg) && !/small>\$\{esc\(rotulo\(it\)\)/.test(dlg), 'data do carrossel em dd/mm/aaaa');
        afirmar.ok(/iconeHtml\('expand-alt'\)/.test(dlg) && /iconeHtml\('close'\)/.test(dlg) && /matchMedia\(TELA_PEQUENA\)/.test(dlg), 'expandir e fechar a imagem; 2 miniaturas por página em tela pequena');
        ['expand-alt', 'close'].forEach(n => afirmar.ok(fs.existsSync(path.join(RAIZ, `base/interface/vendor/icons/fontawesome-free/svg/solid/${n}.svg`)) && new RegExp(`\\.icone-${n} \\{`).test(fs.readFileSync(path.join(RAIZ, 'base/interface/componentes/govbr-ds-mod/icone/icone.css'), 'utf8')), `ícone ${n} em vendor/ e em icone.css`));
        afirmar.ok(!/<dt>Coleção<\/dt>/.test(dlg), 'sem a coleção nos dados do item (o usuário já a escolheu)');
        afirmar.ok(['Marque uma imagem, composição ou índice para adicionar ao mapa.', 'imagens disponíveis no provedor', 'composições calculadas internamente', 'Índices calculados internamente', 'Recursos disponíveis apenas para download'].every(t => dlg.includes(t)), 'textos da janela');
        afirmar.ok(/marcados\.set\(it\.id, new Set\(\)\)/.test(dlg), 'ao abrir um item nada vem marcado (o RGB não entra junto com uma composição)');
        // a mesma imagem pode entrar de novo (cópia da cena de antes para cada par da diferença), e Adicionar limpa as marcas
        afirmar.ok(!/ParaAdicionar = \(it\) =>[^\n]*jaAdicionado/.test(dlg) && !/paraAdicionar = \(it\) =>[^\n]*jaAdicionado/.test(dlg), 'o que já está na lista não é filtrado de Adicionar (F07-CA16)');
        afirmar.ok(/forEach\(k => m\.delete\(k\)\)/.test(dlg), 'Adicionar limpa as marcas do que entrou');
        afirmar.ok(fs.existsSync(path.join(RAIZ, 'base/interface/vendor/govbr-ds/components/accordion.min.css')), 'CSS do Accordion do GovBR-DS em vendor/');
        afirmar.ok(/'composicoes'/.test(app.match(/const ABAS = \[[^\]]*\]/)[0]) && /composicoes: FORM\(/.test(app), 'aba Composições ligada em configuracoes-composicao.js');
    },
};

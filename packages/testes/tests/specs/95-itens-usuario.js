const path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Itens do usuário (persistencia/saneadores.js e criar-itens-usuario.js, compartilhados): validação por tipo e as operações
 * de adicionar, atualizar, remover, mesclar e exportar/importar; cópias que substituem itens oficiais (nucleo/util/substituicoes.js). Roda no Node, sem IndexedDB (valem só na sessão). */
const imp = (rel) => import(pathToFileURL(path.join(RAIZ, rel)).href);
const falha = async (p) => { try { await p; } catch (e) { return e.message; } return null; };

module.exports = {
    nome: 'Itens do usuário: validação por tipo, nome único, limites, mesclar e exportar/importar',
    async run() {
        const { criarSaneadores } = await imp('base/plataforma/persistencia/saneadores.js');
        const { criarItensUsuario } = await imp('base/plataforma/persistencia/criar-itens-usuario.js');
        const limites = { items: { themes: 2, logos: 2, people: 2, timbres: 2 }, nameLength: 10, creditLength: 20, roleLength: 30, roleLines: 2, timbreLength: 40, timbreLines: 2, timbreNameLength: 8, svgBytes: 2000 };
        const s = criarSaneadores({ limites, parseTileTemplate: (t) => ({ ok: /^https:\/\//.test(t), template: t }), obrigatorias: ['--rp-a'] });

        // validadores
        afirmar.igual(s.sanitizeName({ id: 'u-abc123', name: '  Ana   Paula  Souza Lima ' }), { id: 'u-abc123', name: 'Ana Paula ' .trim() }, 'nome limpo e cortado em nameLength');
        afirmar.igual(s.sanitizeName({ id: 'x', name: 'Ana' }), null, 'id sem "u-" é inválido');
        afirmar.igual(s.sanitizeRole({ id: 'u-abc123', name: 'a\n\nb\nc' }).name, 'a\nb', 'cargo: linhas vazias saem e roleLines limita');
        afirmar.igual(s.sanitizeTimbre({ id: 'u-abc123', text: 'Texto longo com mais de oito letras' }), { id: 'u-abc123', name: 'Texto lo', text: 'Texto longo com mais de oito letras' }, 'timbre sem nome: nome = 1ª linha do texto');
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>';
        afirmar.ok(s.sanitizeSvg({ id: 'u-abc123', name: 'L', svg }), 'logotipo válido');
        afirmar.igual(s.sanitizeSvg({ id: 'u-abc123', name: 'L', svg: svg.replace('></svg>', '><script/></svg>') }), null, 'logotipo com script é recusado');
        afirmar.igual(s.sanitizeProvider({ id: 'u-abc123', name: 'M', url: 'http://x/{z}' }), null, 'mapa base com endereço inválido');
        const css = '.rpage[data-theme="t1"] { --rp-a: #fff; }';
        afirmar.ok(s.sanitizeTheme({ id: 't1', name: 'T', css }), 'tema válido');
        afirmar.igual(s.sanitizeTheme({ id: 'outro', name: 'T', css }), null, 'o id do tema tem de ser o do CSS');
        afirmar.igual(s.sanitizeTheme({ id: 't1', name: 'T', css: '.rpage[data-theme="t1"] { color: red; }' }), null, 'tema sem a variável obrigatória');

        // operações
        let avisos = 0;
        const u = criarItensUsuario({
            chave: 'x', app: 'App', limites,
            tipos: { themes: s.sanitizeTheme, logos: s.sanitizeSvg, people: s.sanitizeName, timbres: s.sanitizeTimbre },
            nomeUnico: ['people', 'timbres'], aoMudar: () => avisos++,
        });
        afirmar.igual(u.KINDS, ['themes', 'logos', 'people', 'timbres'], 'KINDS segue a ordem dos tipos');
        const ana = await u.addItem('people', { name: 'Ana' });
        afirmar.ok(/^u-/.test(ana.id), 'id novo começa com u-');
        afirmar.ok(await falha(u.addItem('people', { name: 'ANA' })), 'nome repetido (sem diferenciar caixa) é recusado');
        await u.updateItem('people', ana.id, { name: 'Ana' });   // atualizar com o próprio nome é permitido
        await u.addItem('people', { name: 'Bia' });
        afirmar.ok(/limite/.test(await falha(u.addItem('people', { name: 'Cris' }))), 'limite por tipo');
        afirmar.ok(/dados inválidos/.test(await falha(u.addItem('logos', { name: 'L', svg: 'nada' }))), 'item inválido');
        await u.addItem('themes', { id: 't1', name: 'T', css });
        afirmar.ok(/já existe/.test(await falha(u.addItem('themes', { id: 't1', name: 'T2', css }))), 'tema com id repetido');
        afirmar.ok(/diferente/.test(await falha(u.updateItem('themes', 't1', { id: 'tx', name: 'T', css: css.replace('t1', 'tx') }))), 'atualizar tema com outro id');
        await u.removeItem('people', ana.id);
        afirmar.igual(u.userCatalog().people.map(p => p.name), ['Bia'], 'remover');
        afirmar.ok(avisos >= 5, 'aoMudar é chamado a cada gravação');

        // exportar, importar e mesclar
        const arq = JSON.parse(JSON.stringify(u.exportCatalog()));
        afirmar.ok(arq.app === 'App' && arq.kind === 'catalogo-usuario', 'cabeçalho do arquivo de exportação');
        const v = criarItensUsuario({ chave: 'y', app: 'App', limites, tipos: { themes: s.sanitizeTheme, logos: s.sanitizeSvg, people: s.sanitizeName, timbres: s.sanitizeTimbre }, nomeUnico: ['people', 'timbres'] });
        const r = await v.importCatalog(JSON.stringify(arq));
        afirmar.igual(r.added.sort(), ['Bia', 'T'], 'importar traz os itens');
        afirmar.igual((await v.importCatalog(JSON.stringify(arq))).added, [], 'importar de novo não duplica (o item local vale)');
        afirmar.ok(/exportado pelo App/.test(await falha(v.importCatalog(JSON.stringify({ app: 'Outro', kind: 'catalogo-usuario' })))), 'arquivo de outro aplicativo');
        afirmar.ok(/JSON/.test(await falha(v.importCatalog('{'))), 'JSON inválido');
        afirmar.igual(v.sanitizeCatalog({ people: [{ id: 'u-zzz999', name: 'Z' }, null, { id: 'u-zzz999', name: 'Dup' }] }).rejected, 2, 'sanitizeCatalog descarta inválidos e repetidos');

        // cópia de um item oficial (edição não destrutiva): substitui e base guardados, uma cópia por oficial, alvo fixo
        const { impressao, mesclarOficiais, proprios, copiaDe, listaEfetiva } = await imp('base/nucleo/util/substituicoes.js');
        const oficiais = [{ id: 'chefe', name: 'Chefe', texto: 'a' }, { id: 'analista', name: 'Analista', texto: 'b' }];
        afirmar.igual(impressao({ a: 1, b: [2, { c: 3 }] }), impressao({ b: [2, { c: 3 }], a: 1 }), 'impressão não depende da ordem das chaves');
        afirmar.ok(impressao(oficiais[0]) !== impressao({ ...oficiais[0], texto: 'x' }), 'impressão muda com o conteúdo');
        const w = criarItensUsuario({ chave: 'z', app: 'App', limites: { ...limites, items: { ...limites.items, people: 5 } }, tipos: { people: s.sanitizeName }, nomeUnico: ['people'] });
        const copia = await w.addItem('people', { name: 'Chefe', substitui: 'chefe', base: impressao(oficiais[0]) });
        afirmar.igual([copia.substitui, copia.base], ['chefe', impressao(oficiais[0])], 'a cópia guarda o oficial que substitui e a impressão dele');
        afirmar.ok(/versão sua/.test(await falha(w.addItem('people', { name: 'Outro', substitui: 'chefe' }))), 'uma cópia por oficial');
        const atualizada = await w.updateItem('people', copia.id, { name: 'Chefia', substitui: 'analista' });
        afirmar.igual([atualizada.substitui, atualizada.base], ['chefe', copia.base], 'atualizar a cópia não troca o alvo nem a base');
        const meu = await w.addItem('people', { name: 'Bia' });
        afirmar.igual(w.sanitizeCatalog({ people: [copia, { ...copia, id: 'u-outro1' }] }).rejected, 1, 'na leitura, a segunda cópia do mesmo oficial sai');
        const doUsuario = w.userCatalog().people;
        const m = mesclarOficiais(oficiais, doUsuario, { converter: (u) => ({ ...u, id: u.substitui }) });
        afirmar.igual(m.map(e => e.item.name), ['Chefia', 'Analista'], 'a cópia ocupa o lugar do oficial, na ordem do catálogo');
        afirmar.igual([m[0].item.id, !!m[0].copia, !!m[1].copia], ['chefe', true, false], 'com o id do oficial');
        afirmar.igual(m.map(e => e.desatualizada), [false, false], 'oficial igual ao da edição: em dia');
        afirmar.igual(mesclarOficiais([{ ...oficiais[0], texto: 'novo' }], doUsuario)[0].desatualizada, true, 'oficial mudou no aplicativo: cópia desatualizada');
        afirmar.igual(proprios(doUsuario).map(u => u.id), [meu.id], 'itens próprios não incluem as cópias');
        afirmar.igual(listaEfetiva(oficiais, doUsuario).map(u => u.name), ['Chefia', 'Analista', 'Bia'], 'lista efetiva: oficiais (ou cópias) e depois os próprios');
        await w.removeItem('people', copiaDe(doUsuario, 'chefe').id);
        afirmar.igual(mesclarOficiais(oficiais, w.userCatalog().people)[0].item, oficiais[0], 'restaurar = apagar a cópia: volta o oficial');
    }
};

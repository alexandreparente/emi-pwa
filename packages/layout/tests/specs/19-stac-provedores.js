const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Provedores STAC (ESPECIFICACAO F07 regras 7 a 9, F11-US04): miniatura por recurso de prévia, assinatura SAS (Planetary
 * Computer), campos novos do serviço do usuário e o Testar servidor. Roda no Node, com um servidor STAC simulado (fetch falso). */
const importar = (rel) => import(pathToFileURL(path.join(RAIZ, rel)).href);
const PC = 'https://pc.exemplo/api/stac/v1/', BLOB = 'https://conta.blob.core.windows.net/c/T25MBN_TCI.tif';
const TOKEN = 'https://pc.exemplo/api/sas/v1/token/{colecao}';
const resp = (status, json) => ({ ok: status >= 200 && status < 300, status, json: async () => json });

/** Servidor simulado: landing, coleções, busca e imagem; `imagem(url)` decide o status da leitura */
function servidor({ raiz = PC, ativos, imagem, token = { token: 'st=1&sig=abc', 'msft:expiry': '2999-01-01T00:00:00Z' }, landing } = {}) {
    const pedidos = [];
    const fetchFn = async (url, init = {}) => {
        pedidos.push(url);
        if (url === raiz) return resp(200, landing || { title: 'Simulado', conformsTo: ['https://api.stacspec.org/v1.0.0/item-search'] });
        if (url === raiz + 'collections') return resp(200, { collections: [{ id: 'landsat', item_assets: { red: {} } }, { id: 'sentinel-2-l2a', item_assets: { visual: {} } }] });
        if (url === raiz + 'search') return resp(200, { features: [{ id: 'S2', collection: 'sentinel-2-l2a', properties: { datetime: '2026-11-27T12:00:00Z' }, assets: ativos || { visual: { href: BLOB }, rendered_preview: { href: 'https://pc.exemplo/preview.png' } } }] });
        if (url.startsWith('https://pc.exemplo/api/sas/v1/token/')) return token ? resp(200, token) : resp(500, {});
        if (url.startsWith('https://conta.blob.core.windows.net/') || url.startsWith('https://s3.exemplo/')) return resp(imagem(url), null);
        return resp(404, {});
    };
    return { fetchFn, pedidos };
}

module.exports = {
    nome: 'STAC: miniatura, assinatura SAS, serviço do usuário e Testar servidor',
    async run() {
        const { normalizeItem, ehGeoTiff, tipoRecurso, itemComRecurso, recursosVisiveis } = await importar('js/nucleo/stac/client.js');
        const { criarAssinador, ehAzureBlob } = await importar('js/nucleo/stac/assinatura.js');
        const { testarServidor } = await importar('js/nucleo/stac/teste.js');
        const { sanitizeStac, stacToFonte } = await importar('js/persistencia/itens-usuario.js');

        // catálogo do aplicativo: os três provedores
        const fontes = JSON.parse(fs.readFileSync(path.join(RAIZ, 'itens/stac/fontes.json'), 'utf8')).fontes;
        afirmar.igual(fontes.map(f => f.id), ['bdc', 'earth-search', 'planetary-computer'], 'fontes STAC do aplicativo');
        fontes.forEach(f => afirmar.ok(new URL(f.raiz).protocol === 'https:', `${f.id}: servidor em HTTPS`));
        afirmar.ok(/\{colecao\}/.test(fontes[2].assinatura), 'Planetary Computer: serviço de token com {colecao}');

        // miniatura: recurso de prévia da fonte, ou o padrão
        const raw = { id: 'i', assets: { visual: { href: 'v.tif' }, rendered_preview: { href: 'p.png' }, thumbnail: { href: 't.jpg' } } };
        afirmar.igual(normalizeItem(raw).miniatura, 't.jpg', 'padrão: thumbnail primeiro');
        afirmar.igual(normalizeItem({ ...raw, assets: { visual: raw.assets.visual, rendered_preview: raw.assets.rendered_preview } }).miniatura, 'p.png', 'sem thumbnail: rendered_preview');
        afirmar.igual(normalizeItem(raw, { miniatura: 'rendered_preview' }).miniatura, 'p.png', 'recurso informado pela fonte');
        afirmar.igual(normalizeItem(raw, { miniatura: 'nao-existe' }).miniatura, 't.jpg', 'recurso informado ausente no item: volta ao padrão');
        afirmar.igual(normalizeItem({ id: 'i', assets: { visual: raw.assets.visual } }).miniatura, null, 'sem prévia: null');
        afirmar.igual(normalizeItem(raw).recursos.map(r => r.chave), ['visual', 'rendered_preview', 'thumbnail'], 'recursos do item');

        // recursos: GeoTIFF pelo tipo ou pela extensão; o item guardado leva só o recurso escolhido
        afirmar.ok(ehGeoTiff({ tipo: 'image/tiff; application=geotiff; profile=cloud-optimized', href: 'x' }) && ehGeoTiff({ href: 'https://a/B04.TIF?sig=1' }), 'GeoTIFF pelo tipo e pela extensão');
        afirmar.ok(!ehGeoTiff({ tipo: 'application/xml', href: 'a.tif' }) && !ehGeoTiff({ href: 'p.jpg' }), 'tipo declarado prevalece; JPEG não é GeoTIFF');
        afirmar.igual(['image/jpeg', 'application/xml', '', 'image/tiff'].map((tipo, i) => tipoRecurso({ tipo, href: ['a.jpg', 'm.xml', 'b.json', 'c.tif'][i] })), ['JPEG', 'XML', 'JSON', 'GeoTIFF'], 'tipo para o rótulo');
        const b04 = { chave: 'B04', href: 'https://a/B04.tif', tipo: 'image/tiff', titulo: 'Red' };
        afirmar.igual(itemComRecurso({ id: 'i', ativo: null, recursos: [b04] }, b04), { id: 'i', ativo: { chave: 'B04', href: 'https://a/B04.tif', tipo: 'image/tiff' } }, 'item com o recurso escolhido e sem a lista');
        // Selecionar recursos: só os nomeados (sem diferenciar maiúsculas); vazio = todos
        const comTci = { ativo: { chave: 'TCI' }, recursos: ['AOT', 'B04', 'TCI', 'MTD'].map(k => ({ chave: k, href: `https://a/${k}.${k === 'MTD' ? 'xml' : 'tif'}` })) };
        afirmar.igual(recursosVisiveis(comTci, {}).length, 4, 'sem seleção: todos');
        afirmar.igual(recursosVisiveis(comTci, { recursos: ['tci'] }).map(r => r.chave), ['TCI'], 'só o TCI');
        afirmar.igual(recursosVisiveis(comTci, { recursos: ['TCI', 'B04'] }).map(r => r.chave), ['B04', 'TCI'], 'na ordem do item');
        afirmar.igual(sanitizeStac({ id: 'u-abc123', name: 'X', url: PC, recursos: 'TCI, , TCI' }).recursos, 'TCI', 'seleção limpa');
        afirmar.igual(stacToFonte(sanitizeStac({ id: 'u-abc123', name: 'X', url: PC, recursos: 'TCI, B04' })).recursos, ['TCI', 'B04'], 'a fonte leva a seleção');
        const { nomeArquivo } = await importar('js/imagens/baixar.js');
        afirmar.igual(nomeArquivo({ id: 'S2B_25MBN' }, { chave: 'visual', href: 'https://a/x/TCI.tif?sig=1', tipo: 'image/tiff' }), 'S2B_25MBN_visual.tif', 'nome do arquivo baixado');
        afirmar.igual(nomeArquivo({ id: 'a/b' }, { chave: 'meta data', href: 'https://a/x/', tipo: 'image/tiff' }), 'a_b_meta_data.tif', 'sem extensão no endereço: pelo tipo; sem caracteres proibidos');

        // assinatura: só no Azure, token por coleção guardado até perto de vencer
        afirmar.ok(ehAzureBlob(BLOB) && !ehAzureBlob('https://sentinel-cogs.s3.us-west-2.amazonaws.com/a.tif'), 'reconhece o Azure Blob Storage');
        let agora = Date.parse('2026-11-30T12:00:00Z'), pedidos = 0;
        const fetchToken = async (url) => { pedidos++; return resp(200, { token: 'sig=' + pedidos, 'msft:expiry': '2026-11-30T13:00:00Z', url }); };
        const assinar = criarAssinador(TOKEN, fetchToken, () => agora);
        afirmar.igual(await assinar(BLOB, 'sentinel-2-l2a'), BLOB + '?sig=1', 'token depois de ?');
        afirmar.igual(await assinar(BLOB + '?x=1', 'sentinel-2-l2a'), BLOB + '?x=1&sig=1', 'token reaproveitado e depois de &');
        afirmar.igual(await assinar('https://s3.exemplo/a.tif', 'sentinel-2-l2a'), 'https://s3.exemplo/a.tif', 'fora do Azure não muda');
        agora = Date.parse('2026-11-30T12:56:00Z');
        afirmar.igual(await assinar(BLOB, 'sentinel-2-l2a'), BLOB + '?sig=2', 'perto de vencer: pede outro token');
        afirmar.igual(pedidos, 2, 'um pedido por token');
        const falho = criarAssinador(TOKEN, async () => resp(503, {}));
        afirmar.ok(await falho(BLOB, 'c').then(() => false, e => /HTTP 503/.test(e.message)), 'serviço de token fora do ar dá erro claro');

        // serviço do usuário: campos novos e serviço de token validado
        const s = sanitizeStac({ id: 'u-abc123', name: 'PC', url: PC, miniatura: ' rendered_preview, thumbnail', assinatura: TOKEN, descricao: 'ignorado' });
        afirmar.igual([s.miniatura, s.assinatura, 'descricao' in s], ['rendered_preview', TOKEN, false], 'uma miniatura só, serviço de token guardado, sem texto de legenda');
        afirmar.igual(sanitizeStac({ id: 'u-abc123', name: 'PC', url: PC, assinatura: 'http://x/{colecao}' }), null, 'serviço de token sem https é recusado');
        const f = stacToFonte(s);
        afirmar.igual([f.miniatura, f.assinatura, f.descricao], ['rendered_preview', TOKEN, 'PC'], 'a fonte leva miniatura e assinatura; a legenda usa o nome');
        afirmar.ok(!('assinatura' in stacToFonte(sanitizeStac({ id: 'u-abc123', name: 'X', url: PC }))), 'sem serviço de token, a fonte não assina');

        // Testar servidor
        const fonte = (extra = {}) => ({ raiz: PC, colecoes: [], ativos: ['visual'], ...extra });
        const etapa = (r, e) => r.etapas.find(x => x.etapa === e);

        let sv = servidor({ imagem: (u) => (/sig=abc/.test(u) ? 206 : 409) });
        let r = await testarServidor(fonte(), { fetchFn: sv.fetchFn });
        afirmar.ok(r.ok, 'Azure sem token: o teste acha o serviço e funciona');
        afirmar.igual(r.sugestao, { colecoes: 'sentinel-2-l2a', assinatura: TOKEN }, 'sugere a coleção RGB e o serviço de token');
        afirmar.ok(etapa(r, 'miniatura').ok, 'miniatura encontrada (rendered_preview)');

        r = await testarServidor(fonte({ assinatura: TOKEN, colecoes: ['sentinel-2-l2a'] }), { fetchFn: sv.fetchFn });
        afirmar.ok(r.ok && /token SAS/.test(etapa(r, 'imagem').texto), 'com serviço de token informado, lê assinado');

        sv = servidor({ imagem: () => 206, ativos: { visual: { href: 'https://s3.exemplo/TCI.tif' } } });
        r = await testarServidor(fonte(), { fetchFn: sv.fetchFn });
        afirmar.ok(r.ok && etapa(r, 'miniatura').aviso && !etapa(r, 'miniatura').ok, 'imagem aberta; falta de miniatura é só aviso');
        afirmar.igual(r.hostImagem, 's3.exemplo', 'informa o servidor da imagem');

        sv = servidor({ imagem: () => 403, ativos: { visual: { href: 'https://s3.exemplo/TCI.tif' } } });
        r = await testarServidor(fonte(), { fetchFn: sv.fetchFn });
        afirmar.ok(!r.ok && /login ou chave/.test(etapa(r, 'imagem').texto), 'HTTP 403 fora do Azure: login ou chave, não suportado');

        sv = servidor({ imagem: () => 409, token: null });
        r = await testarServidor(fonte(), { fetchFn: sv.fetchFn });
        afirmar.ok(!r.ok && /token SAS/.test(etapa(r, 'imagem').texto) && !r.sugestao.assinatura, 'Azure sem serviço de token: pede o serviço');

        sv = servidor({ imagem: () => 206, ativos: { B04: { href: 'https://s3.exemplo/B04.tif' } } });
        r = await testarServidor(fonte(), { fetchFn: sv.fetchFn });
        afirmar.ok(r.ok && etapa(r, 'recurso').aviso && /Recursos do item: B04/.test(etapa(r, 'recurso').texto), 'item sem RGB: aviso, lista os recursos e lê o GeoTIFF');

        sv = servidor({ imagem: () => 206, ativos: { meta: { href: 'https://s3.exemplo/m.xml', type: 'application/xml' } } });
        r = await testarServidor(fonte(), { fetchFn: sv.fetchFn });
        afirmar.ok(!r.ok && /nenhum GeoTIFF/.test(etapa(r, 'recurso').texto), 'item sem GeoTIFF impede o uso');

        sv = servidor({ imagem: () => 206, ativos: { visual: { href: 'https://s3.exemplo/TCI.tif' } } });
        r = await testarServidor(fonte({ recursos: ['B04'] }), { fetchFn: sv.fetchFn });
        afirmar.ok(r.ok && etapa(r, 'selecao').aviso && /Nenhum dos recursos selecionados/.test(etapa(r, 'selecao').texto), 'seleção que não existe no item: aviso');

        sv = servidor({ landing: { conformsTo: ['https://api.stacspec.org/v1.0.0/core'] } });
        r = await testarServidor(fonte(), { fetchFn: sv.fetchFn });
        afirmar.ok(!r.ok && /não tem busca/.test(r.etapas[0].texto), 'catálogo sem /search');

        r = await testarServidor(fonte(), { fetchFn: async () => { throw new TypeError('Failed to fetch'); } });
        afirmar.ok(!r.ok && r.etapas.length === 1 && /não respondeu/.test(r.etapas[0].texto), 'servidor sem resposta para na 1ª etapa');
    }
};

import { searchItems, listarColecoes, ATIVOS_PADRAO, ehGeoTiff, recursosVisiveis } from './client.js';
import { criarAssinador, ehAzureBlob, urlDoToken } from './assinatura.js';

/**
 * Teste de um servidor STAC (Configurações > STAC > Testar servidor): percorre o caminho que o card Imagens fará e diz,
 * em cada etapa, o que funcionou e o que falta.
 *   1. página inicial da API;  2. coleção com imagem RGB;  3. busca de um item;  4. recurso RGB no item (sem ele, um GeoTIFF qualquer);
 *   5. miniatura;  6. leitura dos primeiros bytes da imagem (com assinatura SAS, se a fonte informa ou se o servidor pede).
 *
 *   const r = await testarServidor(fonte, { fetchFn });
 *   r = { ok, etapas: [{ etapa, ok, aviso?, texto }], sugestao: { colecoes?, assinatura? }, hostImagem }
 *
 * Recebe a fonte no formato de itens/stac/fontes.json e `fetchFn` (injetável para teste). `ok` é falso quando uma etapa
 * impede o uso; avisos não impedem.
 * `sugestao` traz o que o formulário pode preencher sozinho: a coleção encontrada e o serviço de token que funcionou.
 */

/** Serviço de token SAS tentado quando a fonte não informa: o caminho do Planetary Computer na origem da API */
export const tokenNaOrigem = (raiz) => new URL(raiz).origin + '/api/sas/v1/token/{colecao}';

const host = (url) => { try { return new URL(url).hostname; } catch { return url; } };

/** Lê os primeiros bytes; devolve o status HTTP ou 0 se o pedido nem chegou (rede ou CORS) */
async function lerBytes(fetchFn, href) {
    try { const r = await fetchFn(href, { headers: { Range: 'bytes=0-1023' } }); return r.status; } catch { return 0; }
}

export async function testarServidor(fonte, { fetchFn = fetch } = {}) {
    const etapas = [], sugestao = {};
    const passo = (etapa, ok, texto, aviso = false) => { etapas.push({ etapa, ok, aviso, texto }); return ok; };
    const fim = (ok, hostImagem = '') => ({ ok, etapas, sugestao, hostImagem });

    // 1. página inicial
    try {
        const r = await fetchFn(fonte.raiz, { headers: { Accept: 'application/json' } });
        if (!r.ok) return fim(passo('servidor', false, `O servidor respondeu HTTP ${r.status}.`));
        const j = await r.json();
        const busca = !Array.isArray(j.conformsTo) || j.conformsTo.some(c => /item-search/.test(c)) || (j.links || []).some(l => l.rel === 'search');
        if (!busca) return fim(passo('servidor', false, 'O servidor é um catálogo STAC, mas não tem busca (/search).'));
        passo('servidor', true, `API STAC encontrada${j.title ? ': ' + j.title : ''}.`);
    } catch (e) {
        return fim(passo('servidor', false, `O servidor não respondeu (${e.message || e}). Confira o endereço e a autorização de acesso.`));
    }

    // 2. coleção
    let colecao = (fonte.colecoes || [])[0];
    if (colecao) passo('colecao', true, `Coleção informada: ${colecao}.`);
    else {
        try {
            const cs = await listarColecoes(fonte, fetchFn);
            if (!cs.length) return fim(passo('colecao', false, `Nenhuma coleção declara um recurso RGB (${(fonte.ativos || ATIVOS_PADRAO).join(', ')}). Informe a coleção.`));
            const preferida = cs.find(c => /sentinel-2.*l2a/i.test(c.id)) || cs[0];
            colecao = preferida.id; sugestao.colecoes = colecao;
            passo('colecao', true, `${cs.length} coleção(ões) com imagem RGB; testando ${colecao}.`);
        } catch (e) { return fim(passo('colecao', false, `Não foi possível listar as coleções: ${e.message || e}. Informe a coleção.`)); }
    }

    // 3. busca
    let item;
    try {
        [item] = await searchItems(fonte, { colecoes: [colecao], limite: 1 }, fetchFn, 1);
        if (!item) return fim(passo('busca', false, `A busca em ${colecao} não devolveu nenhum item.`));
        passo('busca', true, `Busca funcionando (item ${item.id}).`);
    } catch (e) { return fim(passo('busca', false, `A busca falhou: ${e.message || e}.`)); }

    // 4. recurso RGB; sem ele, as bandas (GeoTIFF) ainda podem ser escolhidas na janela de resultados
    const nomes = item.recursos.map(r => r.chave).join(', ');
    let ativo = item.ativo;
    if (ativo) passo('recurso', true, `Recurso RGB: ${ativo.chave}.`);
    else {
        const tif = item.recursos.find(ehGeoTiff);
        if (!tif) return fim(passo('recurso', false, `O item não tem nenhum GeoTIFF. Recursos do item: ${nomes}.`));
        ativo = tif;
        passo('recurso', false, `Sem recurso RGB pronto (${(fonte.ativos || ATIVOS_PADRAO).join(', ')}): escolha os recursos na janela de resultados (aparecem em cinza). Recursos do item: ${nomes}.`, true);
    }

    if (fonte.recursos && fonte.recursos.length) {
        const vis = recursosVisiveis(item, fonte).map(r => r.chave);
        passo('selecao', vis.length > 0, vis.length ? `Recursos selecionados no item: ${vis.join(', ')}.`
            : `Nenhum dos recursos selecionados (${fonte.recursos.join(', ')}) existe no item; a janela de resultados ficaria vazia. Recursos do item: ${nomes}.`, !vis.length);
    }

    // 5. miniatura (só aviso: sem ela a busca funciona, mas a janela de resultados não mostra a imagem)
    if (item.miniatura) passo('miniatura', true, `Miniatura: recurso encontrado (${host(item.miniatura)}).`);
    else passo('miniatura', false, `Sem miniatura. Informe o recurso de prévia; recursos do item: ${nomes}.`, true);

    // 6. leitura da imagem
    const href = ativo.href, hostImagem = host(href);
    const assinado = async (modelo) => { try { return await criarAssinador(modelo, fetchFn)(href, item.colecao || colecao); } catch { return null; } };
    if (fonte.assinatura) {
        const url = await assinado(fonte.assinatura);
        if (!url) return fim(passo('imagem', false, `O serviço de token (${host(urlDoToken(fonte.assinatura, colecao))}) não devolveu um token.`), hostImagem);
        const st = await lerBytes(fetchFn, url);
        return fim(passo('imagem', st === 200 || st === 206, st === 200 || st === 206 ? `Imagem lida em ${hostImagem}, com token SAS.` : mensagemLeitura(st, hostImagem)), hostImagem);
    }
    const st = await lerBytes(fetchFn, href);
    if (st === 200 || st === 206) return fim(passo('imagem', true, `Imagem lida em ${hostImagem}, sem chave nem assinatura.`), hostImagem);
    if (ehAzureBlob(href) && [401, 403, 409].includes(st)) {
        const modelo = tokenNaOrigem(fonte.raiz), url = await assinado(modelo);
        if (url && [200, 206].includes(await lerBytes(fetchFn, url))) {
            sugestao.assinatura = modelo;
            return fim(passo('imagem', true, `A imagem precisa de token SAS; o serviço ${host(modelo)} funcionou e foi preenchido.`), hostImagem);
        }
        return fim(passo('imagem', false, `A imagem precisa de token SAS (HTTP ${st}). Informe o serviço de token do provedor.`), hostImagem);
    }
    return fim(passo('imagem', false, mensagemLeitura(st, hostImagem)), hostImagem);
}

function mensagemLeitura(st, h) {
    if (st === 0) return `Não foi possível ler a imagem em ${h}: o servidor não permite acesso entre sites (CORS) ou não respondeu.`;
    if (st === 401 || st === 403) return `${h} exige login ou chave (HTTP ${st}); este tipo de acesso não é suportado.`;
    return `${h} respondeu HTTP ${st} ao ler a imagem.`;
}

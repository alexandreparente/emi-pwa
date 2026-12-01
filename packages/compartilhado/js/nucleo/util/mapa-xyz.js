/**
 * Mapa base XYZ (blocos de 256 px): validação do endereço e da lista de provedores (itens/provedores/provedores.json).
 * Comum aos dois aplicativos; funções puras. A leitura do arquivo fica em catalogos/ler-provedores.js.
 *
 * COMO ADICIONAR UM NOVO PROVEDOR
 *
 * 1. Em compartilhado/itens/provedores/provedores.json (vale para os dois aplicativos), acrescente um objeto à lista "provedores":
 *
 *      {
 *        "id": "meu-servidor",                  // letras, números, "-" e "_"; único; não use "custom"
 *        "nome": "Minha instituição — Ruas",    // texto da opção em "Mapa base"
 *        "url": "https://mapas.exemplo.gov.br/tiles/{z}/{x}/{y}.png",
 *        "credito": "© Minha instituição"       // aparece na legenda dos mapas do relatório
 *      }
 *
 *    - "url" é o modelo do endereço do bloco: https, com {z} (zoom), {x} (coluna) e {y} (linha, contada de
 *      cima para baixo, como no OpenStreetMap). A ordem dos marcadores é livre: o ArcGIS usa
 *      .../tile/{z}/{y}/{x}. {s} é opcional e vira a, b ou c (por exemplo, https://{s}.tile.exemplo.org/...).
 *    - Os blocos devem ter 256 px.
 *    - "padrao" (no topo do JSON) é o provedor selecionado ao abrir e o usado se o escolhido falhar; sem ele,
 *      vale o primeiro da lista.
 *    - A ordem da lista é a ordem das opções; prefira a ordem alfabética pelo nome.
 *
 * 2. Confira se o servidor permite acesso entre sites (CORS, cabeçalho Access-Control-Allow-Origin): sem isso o
 *    navegador não deixa o aplicativo usar os blocos no relatório.
 *
 * 3. Monte de novo (node scripts/montar.mjs) e recarregue a página. Provedor inválido é ignorado e o motivo aparece
 *    em um aviso ao abrir o aplicativo.
 *
 * Responsabilidade: confirme que os termos de uso do servidor permitem baixar blocos e imprimi-los em
 * relatório, e informe o crédito exigido por ele. Servidores que exigem chave ou conta não funcionam sem ela.
 */

/**
 * Valida um modelo de endereço de blocos XYZ de 256 px. Marcadores: {z}, {x}, {y} e {s} (a, b ou c).
 * Retorna { ok: true, template, host } ou { ok: false, error }.
 */
export function parseTileTemplate(text) {
    const template = String(text || '').trim();
    if (!template) return { ok: false, error: 'Informe o endereço dos blocos.' };
    if (!/^https:\/\//i.test(template)) return { ok: false, error: 'O endereço deve começar com https://' };
    for (const m of ['{z}', '{x}', '{y}']) if (!template.includes(m)) return { ok: false, error: 'Faltou o marcador ' + m + ' no endereço.' };
    const other = template.match(/\{(?!z\}|x\}|y\}|s\})[^}]*\}/);
    if (other) return { ok: false, error: 'Marcador não aceito: ' + other[0] + '. Use {z}, {x}, {y} e {s}.' };
    let url;
    try { url = new URL(template.replace(/\{[zxy]\}/g, '1').replace(/\{s\}/g, 'a')); } catch { return { ok: false, error: 'Endereço inválido.' }; }
    if (url.username || url.password) return { ok: false, error: 'O endereço não pode conter usuário e senha.' };
    if (!url.hostname.includes('.')) return { ok: false, error: 'Informe o endereço completo do servidor.' };
    const hasS = template.slice(8).split('/')[0].split('.')[0].includes('{s}');
    const host = hasS ? url.hostname.split('.').slice(1).join('.') : url.hostname;
    return { ok: true, template, host };
}

/**
 * Provedor a partir de um modelo válido (resultado de `parseTileTemplate`):
 * { name, url(z, x, y), attr, credit }. Sem crédito informado, vale o nome do servidor.
 */
export function customProvider(parsed, credit) {
    const template = parsed.template;
    const text = String(credit || '').trim();
    return {
        name: 'Endereço próprio',
        url: (z, x, y) => template.split('{z}').join(z).split('{x}').join(x).split('{y}').join(y).split('{s}').join('abc'[(x + y) % 3]),
        attr: text || parsed.host,
        credit: 'Mapa base: ' + (text || parsed.host)
    };
}

/** Crédito do mapa base para a legenda do relatório */
export function providerCredit(provider) {
    return 'Mapa base: ' + provider.name + ' (' + provider.attr + ')';
}

/**
 * Valida o conteúdo do provedores.json. Entradas inválidas são ignoradas e descritas em `ignored`.
 * `template` é o endereço com os marcadores e `creditText` o crédito como foi escrito (pode ser vazio).
 * @returns {{ providers: {id,name,url,template,attr,creditText,host}[], defaultId: string, ignored: string[] }}
 */
export function parseProviderList(cfg) {
    const list = Array.isArray(cfg && cfg.provedores) ? cfg.provedores : [];
    const providers = [], ignored = [];
    list.forEach((p, i) => {
        const label = 'Mapa base ' + (p && p.id ? p.id : '#' + (i + 1));
        if (!p || typeof p.id !== 'string' || !/^[\w-]+$/.test(p.id) || p.id === 'custom') { ignored.push(label + ' ignorado: "id" inválido.'); return; }
        if (providers.some(x => x.id === p.id)) { ignored.push(label + ' ignorado: "id" repetido.'); return; }
        const parsed = parseTileTemplate(p.url);
        if (!parsed.ok) { ignored.push(label + ' ignorado: ' + parsed.error); return; }
        const built = customProvider(parsed, p.credito);
        providers.push({ id: p.id, name: String(p.nome || p.id), url: built.url, template: parsed.template, attr: built.attr, creditText: String(p.credito || '').trim(), host: parsed.host });
    });
    const defaultId = cfg && providers.some(p => p.id === cfg.padrao) ? cfg.padrao : (providers[0] ? providers[0].id : '');
    return { providers, defaultId, ignored };
}

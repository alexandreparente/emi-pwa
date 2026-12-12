/**
 * Lista de imagens SVG que vêm com o aplicativo (logotipos, setas de norte...), lido de um .json em
 * `itens/<pasta>/`. Cada aplicativo cria uma instância por lista:
 *
 *   const logos = criarListaSvg({ pasta: 'logotipos', chave: 'logotipos', nomes: { item: 'Logotipo', ignorado: 'ignorado', lista: 'logotipos' } });
 *
 * Para acrescentar um item: copie o .svg (com xmlns e viewBox) para `itens/<pasta>/` e acrescente uma linha ao
 * .json: { "id", "nome", "arquivo" }. "padrao" (no topo do .json) é o item inicial. Não é preciso editar o código.
 *
 *   { "padrao": "id do item inicial",
 *     "<chave>": [{ "id": "...", "nome": "...", "arquivo": "x.svg" }] }
 *
 * @param {object} o
 * @param {string} o.pasta pasta dentro de itens/ (o arquivo é `<pasta>.json`, salvo `arquivo`)
 * @param {string} o.chave nome da lista dentro do .json
 * @param {{item: string, ignorado: string, lista: string}} o.nomes textos das mensagens: "Logotipo x ignorado", "lista de logotipos"
 * @param {string} [o.arquivo] nome do .json, se diferente de `<pasta>.json`
 * @returns {{ itens: {id:string, name:string, file:string}[], padrao: string, parse: Function, carregar: Function, achar: Function, url: Function }}
 */
export function criarListaSvg({ pasta, chave, nomes, arquivo = pasta + '.json' }) {
    // este módulo está em js/catalogos/: a pasta itens/ do aplicativo fica dois níveis acima
    const DIR = new URL('../../../itens/' + pasta + '/', import.meta.url);
    const itens = [];
    let padrao = '';

    /** Aceita só nomes simples de arquivo .svg (sem caminhos), para a lista não apontar para fora da pasta */
    const nomeSvg = (v) => typeof v === 'string' && /^[\w.-]+\.svg$/i.test(v) && !v.includes('..');

    /** Valida o conteúdo do .json. Entradas inválidas são ignoradas e descritas em `ignored`. */
    function parse(cfg) {
        const lista = Array.isArray(cfg && cfg[chave]) ? cfg[chave] : [];
        const validos = [], ignored = [];
        lista.forEach((x, i) => {
            const rotulo = nomes.item + ' ' + (x && x.id ? x.id : '#' + (i + 1)), ign = ' ' + nomes.ignorado + ': ';
            if (!x || typeof x.id !== 'string' || !/^[\w-]+$/.test(x.id)) ignored.push(rotulo + ign + '"id" inválido.');
            else if (validos.some(v => v.id === x.id)) ignored.push(rotulo + ign + '"id" repetido.');
            else if (!nomeSvg(x.arquivo)) ignored.push(rotulo + ign + '"arquivo" deve ser um nome simples de arquivo .svg.');
            else validos.push({ id: x.id, name: String(x.nome || x.id), file: x.arquivo });
        });
        const defaultId = cfg && validos.some(v => v.id === cfg.padrao) ? cfg.padrao : (validos[0] ? validos[0].id : '');
        return { itens: validos, defaultId, ignored };
    }

    /** Lê o .json e preenche `itens`. `notify(texto)` recebe os avisos (por exemplo, um aviso na tela) */
    async function carregar(notify = () => {}) {
        let cfg;
        try {
            const resp = await fetch(new URL(arquivo, DIR));
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            cfg = await resp.json();
        } catch (err) { notify('Não foi possível carregar a lista de ' + nomes.lista + ' (' + err.message + ').'); return; }
        const lido = parse(cfg);
        itens.splice(0, itens.length, ...lido.itens);
        padrao = lido.defaultId;
        lido.ignored.forEach(notify);
    }

    return {
        itens,
        /** Id do item inicial (vale depois de `carregar`) */
        get padrao() { return padrao; },
        parse,
        carregar,
        achar: (id) => itens.find(x => x.id === id) || null,
        /** Endereço do arquivo do item no aplicativo */
        url: (item) => new URL(item.file, DIR).href
    };
}

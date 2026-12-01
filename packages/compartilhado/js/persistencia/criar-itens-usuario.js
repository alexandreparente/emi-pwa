import { novoIdUsuario } from '../nucleo/util/limpar.js';
import { armazenamento } from './armazenamento.js';

/**
 * Itens do usuário (criados em Configurações), iguais nos dois aplicativos: guardados no armazenamento do navegador (armazenamento.js)
 * (sem ele, nos testes no Node, valem só na sessão), validados na leitura, ao adicionar, ao atualizar e ao importar.
 * O que muda de um aplicativo para o outro entra por parâmetro:
 *
 *   criarItensUsuario({
 *     chave: 'emiphoto.userCatalog',       // chave no armazenamento do navegador
 *     app: 'EMIPhoto',                     // identifica o arquivo de exportação
 *     limites: LIMITS,                     // LIMITS.items[tipo]: máximo de itens de cada tipo
 *     tipos: { themes: sanitizeTheme, ... },   // um validador por tipo; a ordem das chaves é a ordem de KINDS
 *     nomeUnico: ['people', 'roles'],      // tipos que não repetem o nome (sem diferenciar maiúsculas)
 *     aoMudar: () => bus.emit('user-catalog-change'),
 *   })
 *
 * Formato: { version: 1, <tipo>: [{ id, name, ... }] }. Os ids começam com "u-"; só os temas usam o identificador
 * do próprio CSS. Cada validador recebe o item cru e devolve o item limpo ou null (ver saneadores.js).
 *
 * Cópia de um item oficial (edição não destrutiva, nucleo/util/substituicoes.js): qualquer tipo aceita `substitui`
 * (id do oficial) e `base` (impressão do oficial ao editar), guardados aqui sem passar pelo validador do tipo. Cada
 * oficial tem no máximo uma cópia; o alvo de uma cópia não muda ao atualizá-la.
 */
export function criarItensUsuario({ chave, app, limites, tipos, nomeUnico = [], aoMudar = () => {} }) {
    const KINDS = Object.keys(tipos);
    const vazio = () => ({ version: 1, ...Object.fromEntries(KINDS.map(k => [k, []])) });
    const repetido = (kind, item, ignorarId) => nomeUnico.includes(kind)
        && catalog[kind].some(i => i.id !== ignorarId && i.name.toLowerCase() === item.name.toLowerCase());
    const storage = armazenamento;
    let catalog = vazio();
    const ref = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';

    /** Validador do tipo mais os campos da cópia de um oficial (`substitui`, `base`) */
    function validar(kind, raw) {
        const item = tipos[kind](raw);
        const substitui = ref(raw && raw.substitui, 80);
        return item && substitui ? { ...item, substitui, base: ref(raw.base, 40) } : item;
    }
    const outraCopia = (lista, item, ignorarId) => !!item.substitui && lista.some(i => i.id !== ignorarId && i.substitui === item.substitui);

    /** Valida uma lista de itens: descarta os inválidos e os com id repetido; respeita o limite */
    function sanitizeList(kind, list, existing = []) {
        const items = [], seen = new Set(existing.map(i => i.id));
        let rejected = 0;
        (Array.isArray(list) ? list : []).forEach(raw => {
            const item = validar(kind, raw);
            if (!item || seen.has(item.id) || outraCopia([...existing, ...items], item) || existing.length + items.length >= limites.items[kind]) { rejected++; return; }
            seen.add(item.id);
            items.push(item);
        });
        return { items, rejected };
    }

    /** Valida o conteúdo inteiro do armazenamento */
    function sanitizeCatalog(raw) {
        const novo = vazio();
        let rejected = 0;
        KINDS.forEach(kind => { const r = sanitizeList(kind, raw && raw[kind]); novo[kind] = r.items; rejected += r.rejected; });
        return { catalog: novo, rejected };
    }

    /** Troca o catálogo e grava; se a gravação falhar, o anterior é mantido e o erro sobe */
    async function commit(next) {
        const previous = catalog;
        catalog = next;
        const s = storage();
        if (s) {
            try { await s.set({ [chave]: next }); }
            catch (err) { catalog = previous; throw new Error('não foi possível salvar (' + err.message + ')'); }
        }
        aoMudar();
    }

    /**
     * Acrescenta os itens de `source` que ainda não existem (pelo id).
     * @returns {{ added: string[], rejected: number }} nomes dos itens acrescentados e quantidade descartada
     */
    async function mergeItems(source) {
        const next = { ...catalog };
        const added = [];
        let rejected = 0;
        KINDS.forEach(kind => {
            const r = sanitizeList(kind, source && source[kind], catalog[kind]);
            // um id que já existe não é erro: o item local vale
            const known = new Set(catalog[kind].map(i => i.id));
            const dup = (Array.isArray(source && source[kind]) ? source[kind] : []).filter(i => i && known.has(i.id)).length;
            rejected += Math.max(0, r.rejected - dup);
            if (r.items.length) { next[kind] = [...catalog[kind], ...r.items]; added.push(...r.items.map(i => i.name)); }
        });
        if (added.length) await commit(next);
        return { added, rejected };
    }

    return {
        KINDS, sanitizeCatalog, mergeItems,

        /** Os itens do usuário são mantidos entre sessões? (sim quando o navegador tem IndexedDB) */
        isPersistent: () => !!storage(),

        /** Itens do usuário no momento (não altere o objeto devolvido) */
        userCatalog: () => catalog,

        /** Lê os itens salvos. `notify(texto)` recebe os avisos */
        async loadUserCatalog(notify = () => {}) {
            const s = storage();
            if (!s) return;
            try {
                const got = await s.get(chave);
                const r = sanitizeCatalog(got && got[chave]);
                catalog = r.catalog;
                if (r.rejected) notify(r.rejected + ' item(ns) salvo(s) inválido(s) foram descartados.');
            } catch (err) { notify('Não foi possível ler as configurações salvas (' + err.message + ').'); }
        },

        /** Acrescenta um item e devolve o item guardado. O id é criado aqui, exceto nos temas (o do próprio CSS). */
        async addItem(kind, raw) {
            if (catalog[kind].length >= limites.items[kind]) throw new Error('limite de ' + limites.items[kind] + ' itens atingido.');
            const item = validar(kind, { ...raw, id: kind === 'themes' ? raw.id : novoIdUsuario() });
            if (!item) throw new Error('dados inválidos.');
            if (outraCopia(catalog[kind], item)) throw new Error('este item do aplicativo já tem uma versão sua.');
            if (kind === 'themes' && catalog.themes.some(t => t.id === item.id)) throw new Error('já existe um tema seu com o identificador "' + item.id + '".');
            if (repetido(kind, item)) throw new Error('"' + item.name + '" já está na lista.');
            await commit({ ...catalog, [kind]: [...catalog[kind], item] });
            return item;
        },

        /**
         * Atualiza um item que já existe (o id não muda) e devolve o item guardado. Valem as regras de `addItem`;
         * nomes únicos só não podem repetir o de OUTRO item, e o CSS novo de um tema precisa ter o mesmo identificador.
         * A cópia de um oficial continua substituindo o mesmo oficial, com a mesma `base` se `raw` não trouxer outra.
         */
        async updateItem(kind, id, raw) {
            const atual = catalog[kind].find(i => i.id === id);
            if (!atual) throw new Error('o item não está mais na lista.');
            if (atual.substitui) raw = { ...raw, substitui: atual.substitui, base: raw.base || atual.base };
            if (kind === 'themes' && raw.id !== id) throw new Error('o identificador do CSS ("' + raw.id + '") é diferente do tema que está sendo atualizado ("' + id + '").');
            const item = validar(kind, { ...raw, id });
            if (!item) throw new Error('dados inválidos.');
            if (repetido(kind, item, id)) throw new Error('"' + item.name + '" já está na lista.');
            await commit({ ...catalog, [kind]: catalog[kind].map(i => i.id === id ? item : i) });
            return item;
        },

        async removeItem(kind, id) {
            await commit({ ...catalog, [kind]: catalog[kind].filter(i => i.id !== id) });
        },


        /** Conteúdo do arquivo de exportação */
        exportCatalog: () => ({ app, kind: 'catalogo-usuario', version: 1, exportedAt: new Date().toISOString(), ...catalog }),

        /** Importa um arquivo de exportação (texto JSON). Lança erro se não for um arquivo deste aplicativo */
        async importCatalog(text) {
            let obj;
            try { obj = JSON.parse(text); } catch { throw new Error('o arquivo não é um JSON válido.'); }
            if (!obj || obj.app !== app || obj.kind !== 'catalogo-usuario') throw new Error('não é um arquivo de itens exportado pelo ' + app + '.');
            return mergeItems(obj);
        },
    };
}

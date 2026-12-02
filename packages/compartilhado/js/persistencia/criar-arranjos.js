import { bus } from '../nucleo/util/bus.js';
import { armazenamento } from './armazenamento.js';

/**
 * Arranjo das listas (Configurações): por tipo de lista, a ordem escolhida pelo usuário (subir e descer) e os itens do aplicativo
 * ocultos (olho). Ficam no armazenamento do navegador (armazenamento.js), na chave que o aplicativo informa; sem ele (testes no
 * Node) valem só na sessão. Mudar avisa `user-catalog-change`: os catálogos efetivos mudaram e as listas do aplicativo se refazem.
 *   { [tipo]: { ordem: [chave, ...], ocultos: [chave, ...] } }
 *
 * `arranjar(tipo, itens, chave)` devolve os itens na ordem escolhida (os que não estão na ordem guardada vêm depois, na ordem em
 * que chegaram), sem os ocultos; com `{ comOcultos: true }`, também os ocultos (para a lista de Configurações).
 * Cada aplicativo cria o seu em persistencia/padroes.js, junto com os padrões (porta `padroes`).
 */
export function criarArranjos(STORAGE_KEY) {
    let dados = {};
    const limpaLista = (v) => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string'))] : [];
    const limpar = (raw) => {
        const out = {};
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            Object.entries(raw).forEach(([k, v]) => { if (v && typeof v === 'object') out[k] = { ordem: limpaLista(v.ordem), ocultos: limpaLista(v.ocultos) }; });
        }
        return out;
    };
    const de = (tipo) => dados[tipo] || { ordem: [], ocultos: [] };

    async function carregarArranjos(notify = () => {}) {
        const s = armazenamento();
        if (!s) return;
        try { const got = await s.get(STORAGE_KEY); dados = limpar(got && got[STORAGE_KEY]); }
        catch (err) { dados = {}; notify('Não foi possível ler a ordem e os itens ocultos das listas (' + err.message + ').'); }
    }

    async function gravar(tipo, novo) {
        dados = { ...dados, [tipo]: novo };
        const s = armazenamento();
        if (s) await s.set({ [STORAGE_KEY]: dados });
        bus.emit('user-catalog-change');
    }

    const ehOculto = (tipo, chave) => de(tipo).ocultos.includes(chave);

    function arranjar(tipo, itens, chave, { comOcultos = false } = {}) {
        const { ordem, ocultos } = de(tipo);
        const pos = new Map(ordem.map((k, i) => [k, i]));
        const ordenados = itens.map((x, i) => ({ x, k: chave(x), i }))
            .sort((a, b) => (pos.has(a.k) ? pos.get(a.k) : ordem.length + a.i) - (pos.has(b.k) ? pos.get(b.k) : ordem.length + b.i));
        return ordenados.filter(o => comOcultos || !ocultos.includes(o.k)).map(o => o.x);
    }

    /** Mostra ou oculta o item do aplicativo */
    const alternarOculto = (tipo, chave) => {
        const a = de(tipo);
        return gravar(tipo, { ...a, ocultos: a.ocultos.includes(chave) ? a.ocultos.filter(k => k !== chave) : [...a.ocultos, chave] });
    };

    /** Sobe (delta -1) ou desce (+1) o item; `chaves` é a lista inteira, na ordem mostrada */
    function moverItem(tipo, chaves, chave, delta) {
        const i = chaves.indexOf(chave), j = i + delta;
        if (i < 0 || j < 0 || j >= chaves.length) return Promise.resolve();
        const ordem = [...chaves];
        [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
        return gravar(tipo, { ...de(tipo), ordem });
    }

    return { carregarArranjos, arranjar, ehOculto, alternarOculto, moverItem };
}

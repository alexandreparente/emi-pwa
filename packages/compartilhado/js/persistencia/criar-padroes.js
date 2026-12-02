import { bus } from '../nucleo/util/bus.js';
import { armazenamento } from './armazenamento.js';

/**
 * Itens padrão (estrela em Configurações): para cada tipo de lista, as chaves dos itens que o aplicativo já traz ao abrir.
 * Quem não escolheu nada usa os padrões do aplicativo (marcados nos arquivos de itens/); depois da primeira escolha
 * do usuário, a lista dele vale no lugar. Ficam no armazenamento do navegador (armazenamento.js), na chave que o aplicativo informa; sem ele
 * (testes no Node) valem só na sessão.
 *   { [tipo]: [chave, ...] }   tipo: modelos, themes, providers, stacs, logos, nortes, timbres, fontes, dados
 *
 * Cada aplicativo cria o seu em persistencia/padroes.js: `export const { carregarPadroes, ... } = criarPadroes('emiapp.padroes');`
 */
export function criarPadroes(STORAGE_KEY) {
    let escolhas = {};

    const storage = armazenamento;
    const limpar = (raw) => {
        const out = {};
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) Object.entries(raw).forEach(([k, v]) => { if (Array.isArray(v)) out[k] = [...new Set(v.filter(x => typeof x === 'string'))]; });
        return out;
    };

    /** Lê as estrelas de padrão salvas; se o armazenamento falhar, valem os padrões do aplicativo e `notify` avisa */
    async function carregarPadroes(notify = () => {}) {
        const s = storage();
        if (!s) return;
        try { const got = await s.get(STORAGE_KEY); escolhas = limpar(got && got[STORAGE_KEY]); } catch (err) { escolhas = {}; notify('Não foi possível ler os itens padrão salvos (' + err.message + ').'); }
    }

    /** Chaves padrão do tipo: as do usuário, se ele já escolheu; senão as do aplicativo (`oficiais`) */
    const padroesDe = (tipo, oficiais = []) => (Object.hasOwn(escolhas, tipo) ? escolhas[tipo] : oficiais);
    const ehPadrao = (tipo, chave, oficiais = []) => padroesDe(tipo, oficiais).includes(chave);

    /** Marca ou desmarca o item; em tipos de escolha única (`multi` falso) marcar um desmarca os outros */
    async function alternarPadrao(tipo, chave, oficiais = [], multi = false) {
        const atual = padroesDe(tipo, oficiais);
        escolhas = { ...escolhas, [tipo]: atual.includes(chave) ? atual.filter(k => k !== chave) : (multi ? [...atual, chave] : [chave]) };
        const s = storage();
        if (s) await s.set({ [STORAGE_KEY]: escolhas });
        bus.emit('padroes-change');
    }
    return { carregarPadroes, padroesDe, ehPadrao, alternarPadrao };
}

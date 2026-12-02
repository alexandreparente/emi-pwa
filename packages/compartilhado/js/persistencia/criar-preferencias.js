import { armazenamento } from './armazenamento.js';

/**
 * Preferências do usuário (Configurações > Geral): um objeto pequeno, gravado no armazenamento do navegador na chave que o
 * aplicativo informa; sem armazenamento (testes no Node) valem só na sessão. O aplicativo diz como sanear o objeto lido:
 * `sanear(raw)` aceita só valores conhecidos e devolve o padrão no resto (sanear({}) = as preferências padrão).
 *
 *   const prefs = criarPreferencias({ chave: 'emiapp.preferencias', sanear });
 *   const p = await prefs.carregar(aviso);   await prefs.salvar(p);
 */
export function criarPreferencias({ chave, sanear }) {
    /** Lê as preferências salvas; se o armazenamento falhar, valem as padrão e `notify` avisa */
    async function carregar(notify = () => {}) {
        const s = armazenamento();
        if (!s) return sanear({});
        try { const got = await s.get(chave); return sanear(got && got[chave]); }
        catch (err) { notify('Não foi possível ler as preferências salvas (' + err.message + ').'); return sanear({}); }
    }

    async function salvar(p) {
        const s = armazenamento();
        if (s) await s.set({ [chave]: sanear(p) });
    }

    return { carregar, salvar };
}

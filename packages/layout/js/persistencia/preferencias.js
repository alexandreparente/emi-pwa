/**
 * Preferências de imagem (Configurações > Geral): reamostragem, compressão do PDF e escalas próprias.
 * Ficam no armazenamento do navegador (chave `emilayout.preferencias`); sem ele (testes no Node) valem só na sessão.
 */
import { sanitizeEscalas } from '../nucleo/geo/scale.js';
import { armazenamento } from './armazenamento.js';

const STORAGE_KEY = 'emilayout.preferencias';

export const REAMOSTRAGEM = ['vizinho', 'bilinear', 'bicubica'];
export const COMPRESSAO = ['original', 'light', 'medium', 'strong'];
export const PADRAO = { reamostragem: 'vizinho', compressao: 'original', escalas: [] };

const storage = armazenamento;

/** Aceita só valores conhecidos; o resto volta ao padrão */
export function sanitizePreferencias(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
        reamostragem: REAMOSTRAGEM.includes(r.reamostragem) ? r.reamostragem : PADRAO.reamostragem,
        compressao: COMPRESSAO.includes(r.compressao) ? r.compressao : PADRAO.compressao,
        // só as escalas acrescentadas pelo usuário; as do aplicativo vêm de itens/escalas/numericas.json
        escalas: sanitizeEscalas(r.escalas)
    };
}

/** Lê as preferências salvas; se o armazenamento falhar, valem as padrão e `notify` avisa */
export async function carregarPreferencias(notify = () => {}) {
    const s = storage();
    if (!s) return { ...PADRAO };
    try { const got = await s.get(STORAGE_KEY); return sanitizePreferencias(got && got[STORAGE_KEY]); }
    catch (err) { notify('Não foi possível ler as preferências salvas (' + err.message + ').'); return { ...PADRAO }; }
}

export async function salvarPreferencias(p) {
    const s = storage();
    if (s) await s.set({ [STORAGE_KEY]: sanitizePreferencias(p) });
}

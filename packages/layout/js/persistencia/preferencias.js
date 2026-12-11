/**
 * Preferências do EMILayout (Configurações > Geral e Escalas): reamostragem e compressão das imagens do mapa, dicas
 * (Habilitar dicas, padrão desligado) e escalas próprias.
 * Ficam no armazenamento do navegador (chave `emilayout.preferencias`; mecanismo em criar-preferencias.js).
 */
import { sanitizeEscalas } from '../nucleo/geo/scale.js';
import { criarPreferencias } from '#plataforma/persistencia/criar-preferencias.js';

export const REAMOSTRAGEM = ['vizinho', 'bilinear', 'bicubica'];
export const COMPRESSAO = ['original', 'light', 'medium', 'strong'];
export const PADRAO = { reamostragem: 'vizinho', compressao: 'medium', dicas: false, escalas: [] };

/** Aceita só valores conhecidos; o resto volta ao padrão */
export function sanitizePreferencias(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
        reamostragem: REAMOSTRAGEM.includes(r.reamostragem) ? r.reamostragem : PADRAO.reamostragem,
        compressao: COMPRESSAO.includes(r.compressao) ? r.compressao : PADRAO.compressao,
        dicas: r.dicas === true,
        // só as escalas acrescentadas pelo usuário; as do aplicativo vêm de itens/escalas/numericas.json
        escalas: sanitizeEscalas(r.escalas)
    };
}

const prefs = criarPreferencias({ chave: 'emilayout.preferencias', sanear: sanitizePreferencias });
export const carregarPreferencias = prefs.carregar;
export const salvarPreferencias = prefs.salvar;

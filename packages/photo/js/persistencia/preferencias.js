/**
 * Preferências do EMIPhoto (Configurações > Geral): compressão das imagens do relatório e dicas (Habilitar dicas, padrão
 * desligado).
 * Ficam no armazenamento do navegador (chave `emiphoto.preferencias`; mecanismo em criar-preferencias.js).
 */
import { criarPreferencias } from '#plataforma/persistencia/criar-preferencias.js';

export const COMPRESSAO = ['original', 'light', 'medium', 'strong'];
export const PADRAO = { compressao: 'medium', dicas: false };

/** Aceita só valores conhecidos; o resto volta ao padrão */
export function sanitizePreferencias(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return { compressao: COMPRESSAO.includes(r.compressao) ? r.compressao : PADRAO.compressao, dicas: r.dicas === true };
}

const prefs = criarPreferencias({ chave: 'emiphoto.preferencias', sanear: sanitizePreferencias });
export const carregarPreferencias = prefs.carregar;
export const salvarPreferencias = prefs.salvar;

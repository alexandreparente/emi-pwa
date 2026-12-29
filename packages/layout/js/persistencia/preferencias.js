/**
 * Preferências do EMILayout (Configurações > Geral, Cálculos, Unidades e Escalas): reamostragem e compressão das imagens do mapa, dicas
 * (Habilitar dicas, padrão desligado), método e unidades das medidas (`medidas`, nucleo/medidas-opcoes.js) e escalas próprias.
 * Ficam no armazenamento do navegador (chave `emilayout.preferencias`; mecanismo em criar-preferencias.js).
 */
import { sanitizeEscalas } from '../nucleo/geo/scale.js';
import { MEDIDAS_PADRAO, sanearMedidas } from '../nucleo/medidas-opcoes.js';
import { criarPreferencias } from '#plataforma/persistencia/criar-preferencias.js';

export const REAMOSTRAGEM = ['vizinho', 'bilinear', 'bicubica'];
export const COMPRESSAO = ['original', 'light', 'medium', 'strong'];
export const PADRAO = { reamostragem: 'vizinho', compressao: 'medium', dicas: false, medidas: MEDIDAS_PADRAO, escalas: [] };

/** Aceita só valores conhecidos; o resto volta ao padrão */
export function sanitizePreferencias(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
        reamostragem: REAMOSTRAGEM.includes(r.reamostragem) ? r.reamostragem : PADRAO.reamostragem,
        compressao: COMPRESSAO.includes(r.compressao) ? r.compressao : PADRAO.compressao,
        dicas: r.dicas === true,
        medidas: sanearMedidas(r.medidas),
        // só as escalas acrescentadas pelo usuário; as do aplicativo vêm de itens/escalas/numericas.json
        escalas: sanitizeEscalas(r.escalas)
    };
}

const prefs = criarPreferencias({ chave: 'emilayout.preferencias', sanear: sanitizePreferencias });
let atuais = PADRAO;
export async function carregarPreferencias(notify) { atuais = await prefs.carregar(notify); return atuais; }
/** Grava só a parte que mudou: cada aba cuida da sua, e as outras ficam como estão */
export async function atualizarPreferencias(parte) { atuais = { ...atuais, ...parte }; await prefs.salvar(atuais); }

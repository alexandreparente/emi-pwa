/**
 * Escalas numéricas (1:1.000, 1:5.000…): lista que o layout usa na escala automática e que o usuário escolhe no card 3.
 * A lista padrão vem de itens/escalas/numericas.json; a do usuário fica em Configurações > Geral.
 */
import { sanitizeEscalas } from '../nucleo/geo/scale.js';

const URL_PADRAO = new URL('../../itens/escalas/numericas.json', import.meta.url);

export async function carregarEscalasPadrao() {
    const r = await fetch(URL_PADRAO);
    if (!r.ok) throw new Error('numericas.json: HTTP ' + r.status);
    const l = sanitizeEscalas((await r.json()).escalas);
    if (!l.length) throw new Error('numericas.json: lista de escalas vazia');
    return l;
}

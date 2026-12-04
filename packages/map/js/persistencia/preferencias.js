import { criarPreferencias } from './criar-preferencias.js';
import { ROTULOS } from '../nucleo/rotulos.js';
import { sanearMedicao } from '../nucleo/geo/medicao.js';

/**
 * Preferências do EMIMap. Configurações > Geral: formato das coordenadas (graus decimais ou graus, minutos e segundos) e
 * unidades da área (hectares ou metros quadrados) e do comprimento (automática, metros ou quilômetros). Configurações >
 * Rótulos: o que o botão Rotular medidas mostra em cada tipo de feição (`rotulos.<tipo>.<opção>`, verdadeiro ou falso).
 * Configurações > Medições: método e projeção da área e do comprimento (`medicao`, nucleo/geo/medicao.js).
 * Fábrica comum em persistencia/criar-preferencias.js.
 */
const OPCOES = { coordenadas: ['decimal', 'gms'], area: ['ha', 'm2'], comprimento: ['auto', 'm', 'km'] };

function sanearRotulos(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return Object.fromEntries(Object.entries(ROTULOS).map(([tipo, opcoes]) => {
        const t = r[tipo] && typeof r[tipo] === 'object' ? r[tipo] : {};
        return [tipo, Object.fromEntries(Object.entries(opcoes).map(([k, v]) => [k, typeof t[k] === 'boolean' ? t[k] : v]))];
    }));
}

/** Só valores conhecidos; o resto volta ao padrão (o primeiro de cada lista; nos rótulos, o de ROTULOS) */
export function sanearPreferencias(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const p = Object.fromEntries(Object.entries(OPCOES).map(([k, v]) => [k, v.includes(r[k]) ? r[k] : v[0]]));
    return { ...p, rotulos: sanearRotulos(r.rotulos), medicao: sanearMedicao(r.medicao) };
}

const prefs = criarPreferencias({ chave: 'emimap.preferencias', sanear: sanearPreferencias });
export const carregarPreferencias = prefs.carregar;
export const salvarPreferencias = prefs.salvar;
